"""Local English extraction. Persist literal evidence, leave interpretations to review."""
from .cleanup import unique_rows, REQUEST, AMBIGUOUS
from .directions import directions
import re
from .finder import find_missing
from .conversation import history
from .interview import active_rows, answered_topics, questions
from .validation import check_evidence, clauses, criteria, effective_rows, issue, validate
from .visuals import reference_summary, superseded, visual_view
from .estimates import budget_amount, calculate, estimate_lines
from .deadlines import CALENDAR_DATE, standalone_deadline

# Field, weight, follow-up, conservative evidence vocabulary
FIELDS = [
    ("Objective", 10, "What outcome should this project achieve?", r"\b(?:build|create|need|want|goal|purpose|redesign|revamp|moderni[sz]e[d]?|increase|improve|boost)\b"),
    ("Audience", 10, "Who will use the finished project?", r"\b(?:target audience|intended for|users are|audience is)\b"),
    ("Features", 20, "What should people be able to do when they visit?",
     r"\b(?:stock alerts?|product filters?|save custom measurements|login|log in|sign in|online payments?|payments?|"
     r"pay online|(?:tailoring |doctor |measurement )?appointments?|notifications?|product management|manage products|"
     r"filters?|delivery|shipping rules|shipping|wishlists?|(?:room |class )?bookings?|"
     r"book (?:an? )?(?:appointments?|tables?|rooms?|classes|class|slots?)|(?:table |suite )?reservations?|"
     r"contact form|shopping cart|newsletter(?: sign[ -]?up)?|menu|gallery|search|registration|sign[ -]?up|register|export|dashboard|"
     r"upload(?: (?:images?|files?))?|guest checkout|checkout|accounts?|product catalog(?:ue)?|"
     r"customer reviews|password (?:recovery|reset)|admin panel|stock tracking|availability calendar|live chat)\b"),
    ("Deliverables", 15, "Which pages or deliverables should be handed over?", r"\b(?:website|site|web app|pages?|application|report|mobile app)\b"),
    ("Design", 5, "Which visual choices would make the design meet your expectations?", r"\b(?:modern(?:i[sz](?:e[d]?|ation))?|classy|foodie(?:[ -]related)?|food[ -](?:inspired|themed|related)|professional|stylish|simple|minimalist|palette|navy|attractive|layout)\b"),
    ("Budget", 10, "What budget range should the team work within?", r"₹|\$|€|£|\b(?:budget|INR|USD|EUR|GBP|rupees|dollars)\b"),
    ("Deadline", 10, "What date must the first release be ready by?", r"\b(?:deadline|due|by(?! (?:size|price|colou?r|brand|fabric|category)\b)|as soon as possible|ASAP|quickly|soon|weeks?|months?)\b"),
    ("Content ownership", 5, "Who supplies the content and approves it?", r"\b(?:supply|supplies|provide|provides|responsible|responsibility)\b"),
    ("Technical constraints", 5, "Which technical constraints should the team follow?", r"\b(?:must use|compatible|requires|must support|hosted|hosting|platform)\b"),
    ("Acceptance criteria", 10, "How will you decide that the work is complete?", r"\b(?:accepted when|complete when|done when|acceptance)\b"),
]
VAGUE = re.compile(r"\b(?:modern(?:i[sz](?:e[d]?|ation))?|classy|foodie(?:[ -]related)?|food[ -](?:inspired|themed|related)|professional|stylish|simple|attractive|secure|fast|as soon as possible|ASAP|quickly|soon|maybe|probably|might|if|unless|unsure|possibly)\b", re.I)
REVIEW = re.compile(r"\b(?:no|not|never|without|exclude|instead|avoid|maybe|might|if|unless|could|or|whether|ignore|instructions?)\b|n't|n’t|\?", re.I)
ABSENT = "To be confirmed"


COUNT = r"(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)[ -]+pages?"
MONEY = (r"(?:[-−]\s*)?(?:(?:₹|\$|€|£|INR|USD|EUR|GBP|CAD|AUD)\s*(?:[-−]\s*)?"
         r"\d+(?:,\d+)*(?:\.\d+)?(?:[kK]| lakh)?|\d[\d,.]*\s*(?:INR|USD|dollars|rupees))")
DETAILS = {
    "Deliverables": rf"\b(?:{COUNT}\s+)?(?:website|site|web app|application|report|mobile app|{COUNT}|pages?)\b",

    "Budget": rf"(?:up to |under |about |around |at least )?(?:{MONEY})(?:\s*(?:-|–|to)\s*(?:{MONEY}|\d[\d,]*))?",
    "Deadline": rf"\b(?:as soon as possible|ASAP|quickly|soon|(?:by|due(?: by)?|deadline(?: is)?|within|in)\s+"
                rf"(?:{CALENDAR_DATE.pattern}|[^,;.]+?)(?=,|\.|$| and | with ))",
}


def extract(original):
    rows = []
    seen = set()
    detailed = re.search(r"\b" + REQUEST + r"\s+(?:for|from|with|that|to)\b", original, re.I)
    for sentence in clauses(original):
        quote = sentence.group().strip()
        if not quote:
            continue
        key = quote.rstrip(".").casefold()
        if key in seen or (detailed and re.fullmatch(REQUEST, key, re.I)):
            continue
        seen.add(key)
        start = original.index(quote, sentence.start())
        hits = {field: pattern for field, _, _, pattern in FIELDS if re.search(pattern, quote, re.I)}
        site = re.fullmatch(r"(?:I need|I want|Build|Create) a website for (?:my |a |our )?[a-z]+ business( as soon as possible)?[.]?", quote, re.I)
        if site and not REVIEW.search(quote):
            goal = quote[:site.start(1)] if site[1] else quote
            rows.append(dict(id=str(len(rows)),field="Deliverables",quote=goal,start=start,
                             end=start+len(goal),source="original",status="Confirmed",site_goal=True))
            if site[1]:
                pos = start + site.start(1) + 1
                rows.append(dict(id=str(len(rows)),field="Deadline",quote=site[1].strip(),start=pos,
                                 end=pos+len(site[1].strip()),source="original",status="Unclear"))
            continue
        if re.fullmatch(r"(?:(?:customers?|users?|staff|donors?|visitors?) (?:must be able to|can|must) )?(?:log in|login|sign in|register) and upload (?:images?|photos?|files?|documents?)[.]?", quote, re.I):
            for part in re.split(" and ",quote.rstrip("."),flags=re.I):
                pos=start+quote.index(part)
                rows.append(dict(id=str(len(rows)),field="Features",quote=part,start=pos,end=pos+len(part),
                                 source="original",status="Confirmed"))
            continue
        if not hits and re.match(r"(?:customers?|users?|staff|visitors?|admins?) (?:must be able to|can|must|should be able to) \w+",quote,re.I):
            hits["Features"] = FIELDS[2][3]
        if not hits:
            hits["Other"] = ""
        for token in AMBIGUOUS.finditer(quote):
            rows.append(dict(id=str(len(rows)), field="Other", quote=token[0],
                             start=start+token.start(), end=start+token.end(), source="original", status="Unclear"))
        for field, pattern in hits.items():
            if field == "Features":
                pattern = r"\b(?:customer |online |product |user )?" + pattern
            if field == "Other" and AMBIGUOUS.search(quote):
                continue
            parts = [quote]
            if (len(hits) > 1 or field == "Budget") and not REVIEW.search(quote):
                if field == "Objective":
                    goal = re.search(r"\b(?:to |goal is to )((?:increase|improve|boost|get|attract|sell|generate|reduce|showcase|drive|grow|promote)\b.+?)(?= with | for [₹$£€]|,|\.|$)", quote, re.I)
                    head = re.split(r",| (?:with|by|budget|including|and include|for [₹$£€])\b| for (?=[₹$£€])", quote, maxsplit=1, flags=re.I)[0]
                    if re.match(REQUEST, quote, re.I) and len(re.findall(REQUEST, quote, re.I)) > 1:
                        head = re.split(r" " + REQUEST + r"(?= with | and add |[.!]|$)", head, maxsplit=1, flags=re.I)[0]
                        specific = re.search(r"it should be (?:a|an) ([\w -]+?)(?: that i am making)?$", head, re.I)
                        if specific:
                            head = specific[1]
                    business = re.fullmatch(REQUEST + r" for (?:my |our )?([\w -]+?)(?: business)?[.]?", head, re.I)
                    if business:
                        head = business[1]
                    else:
                        styled = re.fullmatch(r"(?:i want|i need|create|build) (?:a |an )?"
                                              r"(?:classy|modern|luxury|elegant|stylish|minimal) "
                                              r"([\w -]+?) website[.]?", head, re.I)
                        if styled:
                            head = styled[1]
                    parts = [goal[1] if goal else head.rstrip(".") or quote]
                elif field in DETAILS or field in ("Features", "Design"):
                    parts = [m.group() for m in re.finditer(DETAILS.get(field, pattern), quote, re.I)] or parts
                else:
                    # Retain the value after a field marker, not just "must use" or "intended for".
                    marker = re.search(pattern, quote, re.I)
                    parts = [quote[marker.start():].split(",")[0].strip()]
            for part in dict.fromkeys(parts):
                offset = start + quote.index(part)
                unclear = (field == "Other" or REVIEW.search(quote) or VAGUE.search(part)
                           or (field == "Budget" and not re.search(MONEY, part, re.I)))
                if field=="Design" and re.fullmatch(r"(?:The design should be )?simple and professional[.]?",part,re.I):
                    unclear=False
                rows.append(dict(id=str(len(rows)), field=field, quote=part, start=offset,
                                 end=offset+len(part), source="original",
                                 status="Unclear" if unclear else "Confirmed"))
    return rows


def conflicting_limits(rows):
    # Compare only standalone amounts in a common currency or specific due dates.
    # Different milestones, ranges, approximate figures and line items need context.
    limits = {}
    for row in rows:
        if row["status"] != "Confirmed":
            continue
        text = row["quote"].strip().rstrip(".")
        if row["field"] == "Budget":
            text = re.sub(r"^(?:(?:our|my|the) )?budget(?: is| of)?\s*:?\s*", "", text, flags=re.I)
            if not re.fullmatch(r"(?:₹|€|£|INR|USD|EUR|GBP|CAD|AUD)\s*[\d,.]+", text, re.I):
                continue
            for unit in ("INR", "USD", "EUR", "GBP", "CAD", "AUD"):
                value = budget_amount(text, unit)
                if value is not None:
                    limits.setdefault(("Budget", unit), []).append((value, row))
                    break
        if row["field"] == "Deadline":
            day = standalone_deadline(text)
            if day:
                limits.setdefault(("Deadline", "date"), []).append((day, row))
    for (field, unit), values in limits.items():
        if len({value for value, _ in values}) > 1:
            yield issue("limits-"+unit, "Conflict", "Different " + ("budget amounts" if field=="Budget" else "deadlines"),
                        "Confirm which value applies. Edit or exclude the outdated detail.",
                        [row for _, row in values])


def report(project):
    replaced = project.get("visuals",{}).get("resolved",{})
    design_origins = [r["quote"] for r in project["rows"] if r["id"] in replaced]
    evidence = check_evidence(project)
    project = dict(project, rows=unique_rows([r for r in effective_rows(project, evidence) if not superseded(project, r)]))
    rows = active_rows(project)
    review = validate(project, evidence)
    review.extend(conflicting_limits(rows))
    checks = criteria(project)
    confirmed_criteria = [c for c in checks if c["state"] == "Reviewed"]
    answered = answered_topics(project, rows)
    fields = []
    for name, weight, question, _ in FIELDS:
        reason = project.get("not_applicable", {}).get(name)
        if reason and not (name == "Acceptance criteria" and checks):
            fields.append(dict(name=name, weight=weight, value=0, status="Not applicable", question="", reason=reason))
            continue
        matches = [r for r in rows if r["field"] == name]
        if name == "Objective" and not matches:
            matches = [r for r in rows if r.get("site_goal")]
        complete = (name in project["reviewed"] or name in answered) and bool(matches)
        if name in ("Objective","Deliverables") and any(r.get("site_goal") for r in matches):
            complete = True
        if name=="Features" and any(r.get("site_goal") for r in rows) and matches:
            complete=True
        value = 1 if complete and all(r["status"] == "Confirmed" for r in matches) else .5 if matches else 0
        if name == "Acceptance criteria" and confirmed_criteria and not matches:
            value = 1 if len(confirmed_criteria) == len(checks) else .5
        fields.append(dict(name=name, weight=weight, value=value, question=question,
                           status="Complete" if value == 1 else "Partial" if value else "Missing"))
    applicable = [f for f in fields if f["status"] != "Not applicable"]
    gaps = sorted((f for f in applicable if f["value"] < 1), key=lambda f: -f["weight"])
    # Ask only for unanswered decisions. Related questions can still hold a
    # topic at half credit without putting its answered prompt back in the queue.
    interview = questions(project, gaps)
    pending = {q["field"] for q in interview}
    unresolved = {rid for issue in review if not issue["resolved"] for rid in issue["rows"]}
    pending.update(row["field"] for row in rows if row["id"] in unresolved)
    if len(confirmed_criteria) != len(checks):
        pending.add("Acceptance criteria")
    for field in applicable:
        if field["name"] in pending and field["value"] == 1:
            field.update(value=.5, status="Partial")
    brief = []
    checklist = []
    pending_fields = []
    for f in fields + [dict(name="Other")]:
        confirmed = list(dict.fromkeys(r["quote"] for r in rows if r["field"] == f["name"] and r["status"] == "Confirmed"))
        if f["name"] == "Acceptance criteria":
            confirmed.extend(c["text"] for c in confirmed_criteria)
        if f.get("status") == "Not applicable":
            brief.append(f["name"] + ": Not applicable — " + f["reason"])
        elif f["name"] == "Objective" and not confirmed and any(r.get("site_goal") and r["status"]=="Confirmed" for r in rows):
            brief.append("Objective: See the website requirement under Deliverables.")
        elif f["name"] != "Other" or confirmed:
            brief.append(f["name"] + ": " + (" ".join(confirmed) or ABSENT))
        if f["name"] in ("Features", "Deliverables"):
            checklist.extend(confirmed)
        if f.get("status") == "Partial":
            pending_fields.append(f["name"])
    blockers = [f["name"] for f in gaps if f["name"] in ("Objective","Features","Deliverables")]
    total = sum(f["weight"] for f in applicable)
    score = round(100 * sum(f["weight"]*f["value"] for f in applicable)/total, 1) if total else None
    ordered = sorted(interview, key=lambda q: bool(q["deferred"]))
    blockers.extend(dict.fromkeys(i["title"] for i in review if i["critical"] and not i["resolved"]))
    blockers.extend(q["topic"] for q in interview if q.get("parent") and q["id"] not in ("payment-methods","login-method"))
    if not checklist:
        blockers.append("Confirm at least one feature or deliverable")
    if len(confirmed_criteria) != len(checks):
        blockers.append("Acceptance criteria review")
    for row in project["rows"]:
        if row["status"] == "Excluded":
            brief.append("Excluded: "+row["quote"])
        elif row.get("priority") and row["status"] == "Confirmed":
            brief.append(row["priority"]+": "+row["quote"])
    for item in review:
        if item["resolved"]:
            brief.append(item["title"]+": "+item["resolved"]["text"])
    brief.extend(reference_summary(project))
    if pending_fields:
        brief.append("Open decisions (To be confirmed): "+", ".join(pending_fields))
    prompts = [
        (q["id"], q["prompt"] + (" ["+next(r["quote"] for r in rows if r["id"]==q["target"])+"]" if q["target"] else ""))
        for q in ordered
    ]
    review_prompts = [(i["id"], i["message"]) for i in review if i["category"] != "Evidence"
                      and not i["resolved"] and i["id"] not in {q["id"] for q in ordered}]
    prompts = review_prompts + prompts
    approvals = project.pop("approval_log", [])
    last = approvals[-1] if approvals else None
    current = bool(last and last["revision"] == project["revision"] and not blockers)
    estimate = calculate(project, review, blockers)
    notes = project.get("developer_notes", {})
    if notes:
        brief.append("Additional notes for the developer (context only)\n" +
                     "\n".join(f"• {step} — {note}" for step,note in notes.items()))
    brief.append("\n".join(estimate_lines(estimate)))
    finder, suggestions = find_missing(project)
    missing = [q["prompt"] for q in interview if q.get("parent") or q["field"]=="Other"]
    if missing:
        brief.append("Decisions still needed\n" + "\n".join("• " + line for line in missing))
    sources = {s["id"]:s for s in project.get("sources", [])}
    initial = {r["field"] for r in project["rows"] if r["source"]=="original"}
    for row in project["rows"]:
        source = sources.get(row["source"], {})
        prior = source.get("turn", {}).get("original_row") or {}
        key = row.get("question") or ""
        if row.get("suggestion"):
            group = 3
        elif row.get("note_step"):
            group = 4
        elif (row["status"]=="Unclear" or prior.get("status")=="Unclear" or key.startswith("clarify-")
              or key in ("donation-kind","donation-images","booking-kind","login-audience","search-filters","notices","dashboard","payment-required")):
            group = 1
        elif row.get("visual") or row["id"]=="approved-visual-direction":
            group = 1 if design_origins else 2
            if design_origins:
                row["origin_text"] = " · ".join(design_origins)
        elif key and (row.get("parent") or row["field"] not in initial):
            group = 2
        elif key or row["source"]!="original":
            group = 4
        else:
            group = 0
        row.setdefault("review_group",group)
        row.setdefault("origin_text",prior.get("quote") or source.get("prompt") or row.get("note_step"))
    return dict(project, cleaned=project.get("cleaned", project.get("original","")), fields=fields, score=score, evidence=evidence, validation=review,
                directions=directions(project.get("cleaned", project.get("original",""))), visuals=visual_view(project), estimate=estimate,
                conflict_resolutions=project.get("conflict_resolutions", []),
                criteria=checks, approval=dict(current=current, latest=last, eligible=not blockers),
                interview=interview, conversation=history(project, interview), finder=finder, suggestions=suggestions,
                blockers=blockers, brief="\n\n".join(brief),
                checklist="\n".join("☐ "+s for s in dict.fromkeys(checklist)) or ABSENT,
                questions="\n".join(f"{i}. {prompt}" for i,(_,prompt) in enumerate(prompts[:5],1)))

