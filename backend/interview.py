"""Adaptive questions and explicit scope transitions, independent of HTTP and providers."""
import re
import uuid
from .validation import confirmed_payments, payment_methods_known, payment_rows

PRIORITIES = ("Must have", "Should have", "Could have", "Won't have")
NEGATIVE = re.compile(r"\b(?:no|not|without|exclude|never|avoid)\b", re.I)
ROOTS = {"Features", "Deliverables", "Objective"}


def active_rows(project):
    return [row for row in project["rows"] if row["status"] in ("Confirmed", "Unclear")]


def question(key, field, prompt, mode="text", options=(), target=None, parent=None):
    return dict(id=key, field=field, prompt=prompt, mode=mode, options=options,
                target=target, parent=parent)


OPTIONS = {
    "Content ownership": ["Client supplies content", "Team supplies content", "Shared responsibility"],
    "Objective": ["Generate enquiries", "Sell products", "Increase bookings", "Showcase work"],
    "Features": ["Contact form", "Search", "Booking", "Customer login", "Online payments"],
    "Deliverables": ["Landing page", "Multi-page website", "Online store", "Design files"],
    "Design": ["Modern Minimal", "Modern Luxury", "Modern Tech", "Modern Corporate", "Modern Creative"],
    "Budget": ["Fixed spending limit", "Flexible range", "Request a cost estimate first"],
    "Audience": ["New customers", "Returning customers", "Business buyers", "Internal team"],
    "Deadline": ["Within two weeks", "Within a month", "Flexible launch date"],
    "Technical constraints": ["Use existing hosting", "Let the team suggest a platform", "Keep the current content management system"],
    "Acceptance criteria": ["Client walkthrough", "User testing", "Agreed checklist review"],
}


FOLLOW_UPS = {
    "Objective": "Is there another goal you want to achieve?",
    "Features": "What other features do you need?",
    "Deliverables": "Do you need any other pages, files or finished work?",
    "Audience": "Who else will use it?",
    "Budget": "Is there anything else we should know about the budget?",
    "Deadline": "Are there other dates we need to plan around?",
    "Design": "Are there other design details you want to include?",
    "Content ownership": "Who else will provide or approve the content?",
    "Technical constraints": "Are there any other tools or systems we need to use?",
    "Acceptance criteria": "What else should the team check before you accept the work?",
}


def questions(project, gaps):
    rows = active_rows(project)
    queue = []
    payments = payment_rows(project)
    has_payments = bool(confirmed_payments(project))
    if has_payments:
        if not payment_methods_known(rows):
            queue.append(question("payment-methods", "Technical constraints",
                                  "Which payment methods must customers be able to use?", "multi",
                                  ["Cards", "UPI", "Bank transfer"], parent="payments"))
    elif payments and not any(row["status"] == "Confirmed" for row in payments):
        queue.append(question("payment-required", "Features", "Should the first release accept online payments?",
                              "yesno", ["Yes", "No"], target=payments[0]["id"]))
    for gap in sorted(gaps, key=lambda f: (f["name"] not in ROOTS, -f["weight"])):
        field = gap["name"]
        unclear = [r for r in rows if r["field"] == field and r["status"] == "Unclear"]
        if unclear:
            for row in unclear:
                if queue and queue[0]["id"] == "payment-required" and row["id"] == queue[0]["target"]:
                    continue
                queue.append(question("clarify-"+row["id"], field,
                                      "What should the brief say about this detail?",
                                      target=row["id"]))
        elif not any(r.get("question") == "field-"+field for r in rows):
            prompt = gap["question"]
            if gap["status"] == "Partial":
                prompt = FOLLOW_UPS.get(field, prompt)
            queue.append(question("field-"+field, field, prompt))
    for q in queue:
        field = q["field"]
        if q["mode"] != "text" or field not in OPTIONS:
            continue
        options = OPTIONS[field]
        known = " ".join(r["quote"] for r in rows if r["field"] == field and r["status"] == "Confirmed")
        if q["target"]:
            q["prompt"] = next(g["question"] for g in gaps if g["name"] == field)
        if field == "Features" and re.search(r"\bbooking(s)?\b", known, re.I):
            q["prompt"] = "What kind of booking should visitors be able to make?"
            options = ["Appointment booking", "Table reservation", "Class booking", "Room booking"]
        elif field == "Objective" and re.search(r"moderni[sz]|revamp|redesign|make .* modern", project.get("original", ""), re.I):
            q["prompt"] = "What should the redesign improve most?"
            options = ["Update the look and feel", "Make it easier to use on phones", "Simplify navigation", "Increase enquiries"]
        elif field == "Budget" and known:
            q["prompt"] = "Is the budget fixed or flexible?"
        elif field == "Deliverables" and re.search(r"pages?|website", known, re.I):
            options = ["Home page", "About page", "Services page", "Gallery page", "Contact page"]
        q.update(mode="multi" if field in ("Features", "Deliverables", "Audience") else "single",
                 options=[v for v in options if v.lower() not in known.lower()])
    skipped = project.get("deferred", {})
    return [dict(q, deferred=skipped.get(q["id"])) for q in queue]


def suggestions(project):
    rows = active_rows(project)
    if any(r["field"] == "Features" and r["status"] == "Confirmed" and
           re.search(r"\b(?:login|log in)\b", r["quote"], re.I) and not NEGATIVE.search(r["quote"]) for r in rows):
        if not any(re.search(r"password (?:reset|recovery)", r["quote"], re.I) for r in project["rows"]):
            return [dict(id="password-recovery", field="Features", text="Password recovery for customer accounts")]
    return []


def apply_action(project, action, state):
    kind, key = action.kind, action.key
    rows = project["rows"]
    row = next((r for r in rows if r["id"] == key), None)
    text = action.text.strip()
    if kind in ("answer","defer","revisit","finish-field"):
        q = next((q for q in state["interview"] if q["id"] == key), None)
        if not q:
            raise ValueError("This question changed. Please check the latest questions.")
        deferred = project.setdefault("deferred", {})
        if kind == "defer":
            if text not in ("Skip","Not sure","Decide later"):
                raise ValueError("Choose why you want to leave this for later.")
            deferred[key] = text
            return
        deferred.pop(key, None)
        if kind == "revisit":
            return
        if kind == "finish-field":
            matches = [r for r in active_rows(project) if r["field"] == q["field"]]
            if not key.startswith("field-") or not matches or any(r["status"] != "Confirmed" for r in matches):
                raise ValueError("Check each detail before marking this topic complete.")
            project["reviewed"].append(q["field"])
            project["sources"].append(dict(id=uuid.uuid4().hex, type="field review",
                                           text="Confirmed existing scope for "+q["field"]))
            return
        options = list(dict.fromkeys(action.choices))
        if any(choice not in q["options"] for choice in options) or (q["mode"] != "multi" and len(options)>1):
            raise ValueError("Choose a listed answer or enter your own wording.")
        answer = ", ".join([*options, *([text] if text else [])])
        if not answer:
            raise ValueError("Enter or select an answer.")
        if answer.lower().strip(".!? ") in ("not sure","unsure","skip","decide later","i don't know","tbd","to be confirmed"):
            deferred[key] = "Not sure"
            return
        if key == "payment-required" and options:
            answer = ("Online payments are required." if options[0]=="Yes" else "Online payments are excluded.") + (" "+text if text else "")
        if key == "payment-methods":
            answer = "Payment methods: "+answer
        row = next((r for r in rows if r["id"] == q["target"]), None)
        mode = "Reviewed answer transcript" if action.input_mode == "voice" else "Questionnaire answer"
        record(project, row, q["field"], answer, key, q["parent"], mode, q["prompt"])
        if key == "payment-required" and options == ["No"]:
            changed = next(r for r in rows if r.get("question")==key)
            changed.update(status="Excluded", priority="Won't have")
        if key.startswith("field-") and action.complete and q["field"] not in project["reviewed"]:
            project["reviewed"].append(q["field"])
    elif kind in ("accept","reject"):
        suggestion = next((s for s in state["suggestions"] if s["id"] == key), None)
        if not suggestion:
            raise ValueError("This suggestion is no longer available.")
        new = record(project,None,suggestion["field"],suggestion["text"],None,None,"suggestion approval" if kind=="accept" else "suggestion rejection")
        if kind == "reject":
            new.update(status="Excluded", priority="Won't have")
    elif kind in ("priority","remove"):
        if not row:
            raise ValueError("This item is no longer in the project.")
        if kind == "remove":
            rows.remove(row)
        else:
            if text not in PRIORITIES:
                raise ValueError("Select a valid priority.")
            if text == "Won't have":
                row.setdefault("previous_status",row["status"])
                row["status"]="Excluded"
            elif row["status"]=="Excluded":
                # Reopening an exclusion requires explicit evidence review.
                row["status"]="Unclear"
                row.pop("previous_status",None)
            row["priority"]=text
        if row["field"] in project["reviewed"] and (kind=="remove" or row["status"]!="Confirmed"):
            project["reviewed"].remove(row["field"])
    else:
        raise ValueError("Unknown scope action.")


def record(project, row, field, text, key, parent, kind, prompt=None):
    source = uuid.uuid4().hex
    project.setdefault("sources", []).append(dict(id=source, type=kind, text=text, prompt=prompt))
    if row is None:
        row = dict(id=uuid.uuid4().hex)
        project["rows"].append(row)
    row.update(field=field, quote=text, start=0, end=len(text), source=source,
               question=key, parent=parent, status="Confirmed")
    project.setdefault("not_applicable",{}).pop(field,None)
    return row


def reconcile(project, evidence_rows):
    if not confirmed_payments(dict(project, rows=evidence_rows)):
        project["rows"] = [r for r in project["rows"] if r.get("parent") != "payments"]
        project.get("deferred",{}).pop("payment-methods",None)

