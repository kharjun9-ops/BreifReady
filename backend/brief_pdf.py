"""Build a fixed first-page executive summary and a flowing revision appendix."""
from datetime import datetime
from functools import lru_cache
from html import escape
from io import BytesIO
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .estimates import estimate_lines, range_text

ROOT = Path(__file__).resolve().parent
REFS = ROOT.parent / "frontend" / "public" / "references"
INK = colors.HexColor("#192d27")
GREEN = colors.HexColor("#22553e")
MUTED = colors.HexColor("#465f51")
BORDER = colors.HexColor("#c6d4c7")
PAPER = colors.HexColor("#edf1e8")
WIDTH = A4[0] - 96 - 12  # Account for the frame's left and right padding.


@lru_cache(maxsize=1)
def styles():
    normal = TTFont("BriefSans", str(ROOT / "fonts" / "DejaVuSans.ttf"))
    bold = TTFont("BriefBold", str(ROOT / "fonts" / "DejaVuSans-Bold.ttf"))
    pdfmetrics.registerFont(normal)
    pdfmetrics.registerFont(bold)
    base = ParagraphStyle("Base", fontName="BriefSans", textColor=INK, fontSize=10,
                          leading=15, spaceAfter=6, splitLongWords=True)
    return normal.face.charWidths, {
        "normal": base,
        "title": ParagraphStyle("Title", parent=base, fontName="BriefBold", fontSize=29,
                                leading=36, textColor=GREEN, spaceAfter=10),
        "meta": ParagraphStyle("Metadata", parent=base, fontName="BriefBold", fontSize=9,
                               textColor=MUTED, leading=14, spaceAfter=16),
        "head": ParagraphStyle("Heading", parent=base, fontName="BriefBold", fontSize=13,
                               textColor=GREEN, leading=18, spaceBefore=12, spaceAfter=5,
                               keepWithNext=True),
        "note": ParagraphStyle("Note", parent=base, fontSize=8.5, leading=13, textColor=MUTED),
        "metric": ParagraphStyle("Metric", parent=base, fontName="BriefBold", fontSize=11,
                                  leading=15, spaceAfter=0),
    }


def paragraph(text, kind="normal"):
    glyphs, definitions = styles()
    # Write unmapped characters as code points rather than losing them in export.
    mapped = "".join(ch if ord(ch) in glyphs or ch in "\r\n\t"
                     else f"[U+{ord(ch):04X}]" for ch in str(text))
    markup = escape(mapped.replace("\r\n", "\n").replace("\r", "\n").replace("\t", "    "))
    return Paragraph(markup.replace("\n", "<br/>"), definitions[kind])


def shortened(text, length):
    single_line = " ".join(str(text).split())
    return single_line if len(single_line) <= length else single_line[:length].rstrip() + "..."


def scope_lines(rows):
    return list(dict.fromkeys(r["quote"] for r in rows if r["status"]=="Confirmed"
                              and r["field"] in ("Features", "Deliverables")))


def estimate_metrics(estimate):
    if not estimate:
        return [("Work", "To be confirmed"), ("Cost", "To be confirmed"), ("Time to finish", "To be confirmed")]
    return [("Work", range_text(estimate["effort"], "hours")),
            ("Cost", range_text(estimate["cost"], estimate["assumptions"]["currency"])),
            ("Time to finish", range_text(estimate["duration"], "weeks"))]


def executive(state, handoff, estimate, appendix):
    current = state["approval"]["current"]
    revision = state["revision"]
    scope = scope_lines(handoff["rows"])
    metrics = estimate_metrics(estimate)
    table = Table([[paragraph(name, "note"), paragraph(value, "metric")] for name,value in metrics],
                  colWidths=[125, WIDTH - 125])
    table.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,-1),PAPER), ("VALIGN",(0,0),(-1,-1),"TOP"),
        ("LEFTPADDING",(0,0),(-1,-1),10), ("RIGHTPADDING",(0,0),(-1,-1),10),
        ("TOPPADDING",(0,0),(-1,-1),8), ("BOTTOMPADDING",(0,0),(-1,-1),7),
        ("LINEBELOW",(0,0),(-1,-2),0.4,BORDER),
    ]))
    content = [
        paragraph("Project brief", "title"),
        paragraph(f"{'APPROVED' if current else 'DRAFT'}  /  VERSION {revision}", "meta"),
    ]
    if current:
        approved_at = datetime.fromisoformat(handoff["approved_at"])
        content.append(paragraph(approved_at.strftime("Approved on %d %B %Y at %H:%M %Z"), "note"))
    objective = next((r["quote"] for r in handoff["rows"] if r["status"]=="Confirmed" and r["field"]=="Objective"), "")
    if objective:
        content.append(paragraph(shortened(objective, 140)))
    content.append(paragraph("What’s included", "head"))
    content.extend(paragraph("- "+shortened(line, 120)) for line in scope[:4])
    if not scope:
        content.append(paragraph("To be confirmed"))
    if len(scope) > 4:
        content.append(paragraph(f"{len(scope)-4} more items in the full brief.", "note"))
    content.extend([paragraph("Estimated cost and time", "head"), table, Spacer(1, 6)])
    if estimate:
        caution = {
            "partial": "These totals leave out items that still need a time estimate.",
            "conditional": "Some details are still open and could change these estimates.",
            "unavailable": "Add hours for confirmed work to get an estimate.",
        }.get(estimate["status"], "Check these estimates with your developer before agreeing on a price or date.")
        content.append(paragraph(caution, "note"))
        for field, title in [("budget", "Client budget"), ("deadline", "Requested deadline")]:
            if estimate["client"][field]:
                content.append(paragraph(title+": "+shortened(" / ".join(estimate["client"][field]), 100), "note"))
    else:
        content.append(paragraph("This approved version has no recorded estimate.", "note"))
    blockers = state["blockers"]
    content.append(paragraph("What’s left to confirm", "head"))
    if blockers:
        content.append(paragraph(f"Items to check before approval — {len(blockers)}"))
        content.extend(paragraph("- "+shortened(value,100), "note") for value in blockers[:4])
    else:
        content.append(paragraph("All details required for approval are complete. The full brief lists any other topics still to confirm.", "note"))
    content.append(paragraph("Full details follow on the next pages." if appendix else
                             "One-page summary. Select “Include full project details” to save the full brief.", "note"))
    return content


def estimate_detail(estimate):
    if not estimate:
        return [paragraph("No estimate was recorded for this version.")]
    data = estimate["assumptions"]
    currency = data["currency"]
    parts = [paragraph(line) for line in estimate_lines(estimate)]
    rate = f"{data['hourly_rate']} {currency}" if data["hourly_rate"] else "To be confirmed"
    capacity = data["hours_per_week"] or "To be confirmed"
    parts.extend([
        paragraph(f"Hourly rate {rate} · Hours available per week {capacity}"),
        paragraph(f"Setup {data['shared_setup']['low']} - {data['shared_setup']['high']} hours · Extra time for testing and changes {data['testing_percent']}%"),
        paragraph(f"Other costs {data['external_charges']} {currency} · Waiting time {data['sequencing_weeks']} weeks"),
        paragraph(f"Start date: {data['start_date'] or 'To be confirmed'}."),
    ])
    for field in ("budget", "deadline"):
        parts.append(paragraph("Client "+field+": "+(" / ".join(estimate["client"][field]) or "To be confirmed")))
        if field in estimate["comparison"]:
            parts.append(paragraph(estimate["comparison"][field], "note"))
    for item in estimate["items"]:
        parts.append(paragraph(f"{item['text']} | {range_text(item['hours'], 'hours')} | "
                               f"{item['source']} | {item['complexity'].capitalize()}"))
    if estimate["excluded"]:
        parts.append(paragraph("Left out of the estimate", "head"))
        parts.extend(paragraph("- "+r) for r in estimate["excluded"])
    parts.append(paragraph(f"Calculation method {estimate['model']} · Settings version {estimate['assumptions_version']}", "note"))
    return parts


def visual_reference_pages(handoff, images):
    direction = handoff.get("visuals", {})
    if not direction.get("approved") or not images:
        return []
    parts = [paragraph("Design examples", "head"),
             paragraph("The brief lists the design details you approved. These images are examples.", "note")]
    for label, raw in images:
        width, height = ImageReader(BytesIO(raw)).getSize()
        scale = min(240 / width, 130 / height)
        thumbnail = Image(BytesIO(raw), width=width*scale, height=height*scale)
        thumbnail.hAlign = "LEFT"
        parts.append(KeepTogether([thumbnail, paragraph(label, "note"), Spacer(1, 7)]))
    return parts


def footer(canvas, doc):
    canvas.setFillColor(GREEN)
    canvas.setFont("BriefBold", 10)
    canvas.drawString(48, A4[1]-38, "BriefReady")
    canvas.setFillColor(MUTED)
    canvas.setFont("BriefSans", 8)
    canvas.drawRightString(A4[0]-48, A4[1]-38, "Team TechChase")
    canvas.setStrokeColor(BORDER)
    canvas.line(48, 39, A4[0]-48, 39)
    canvas.drawString(48, 27, "Project brief")
    canvas.drawRightString(A4[0]-48, 27, str(doc.page))


def build_pdf(state, appendix, images):
    approved = state["approval"]["current"]
    handoff = state["approval"]["latest"] if approved else state
    estimate = handoff.get("estimate")
    content = executive(state, handoff, estimate, appendix)
    if appendix:
        content.extend([PageBreak(), paragraph("Project details", "title"),
                        paragraph("Project brief", "head")])
        brief = handoff["brief"]
        if estimate:
            # Older approved briefs used a different heading for the saved estimate.
            # Keep the approved text intact and show the figures once in the detail section.
            body, _, ending = brief.rpartition("\n\n")
            if ending == "\n".join(estimate_lines(estimate)) or ending.startswith("Indicative estimate ("):
                brief = body
        content.extend(paragraph(item) for item in brief.split("\n\n"))
        for key, title in [("checklist", "Project checklist"), ("questions", "Client questions")]:
            content.append(paragraph(title, "head"))
            content.extend(paragraph(line) for line in (handoff[key] or "No pending questions.").splitlines())
        if state["blockers"]:
            content.append(paragraph("Needed for approval", "head"))
            content.extend(paragraph("- "+line) for line in state["blockers"])
        detail = estimate_detail(estimate)
        content.append(KeepTogether([paragraph("How we calculated the estimate", "head"), *detail[:8]]))
        content.extend(detail[8:])
        content.extend(visual_reference_pages(handoff, images))
    output = BytesIO()
    doc = SimpleDocTemplate(output, pagesize=A4, leftMargin=48, rightMargin=48, topMargin=62,
                            bottomMargin=53, title=f"BriefReady | Version {state['revision']}", author="BriefReady")
    doc.build(content, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()

