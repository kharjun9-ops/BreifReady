"""Adaptive questions and explicit scope transitions, independent of HTTP and providers."""
import re
from .context import DISCOVERY, business
from .estimates import BUDGET_TERMS, ESTIMATE_FIRST, budget_plan, feature_options
from .conversation import record, reply
from .cleanup import AMBIGUOUS
from .followups import BOOKING, SIGN_IN, pending_followups
from .validation import PAYMENTS, confirmed_payments, payment_rows

PRIORITIES = ("Must have", "Should have", "Could have", "Won't have")
ROOTS = {"Features", "Deliverables", "Objective"}


def active_rows(project):
    return [row for row in project["rows"] if row["status"] in ("Confirmed", "Unclear")]


def answered_topics(project, rows):
    """Derive answers from current evidence, including drafts saved before turn history."""
    deferred = set(project.get("deferred", {}))
    deferred.add(project.get("revisit"))
    answered = set()
    for row in rows:
        field = row["field"]
        key = "field-" + field
        # A branch answer (e.g. the sign-in method) doesn't answer the whole topic.
        if (field == "Design" or row["status"] != "Confirmed" or row["source"] == "original"
                or row.get("question") not in (key, "clarify-" + row["id"])
                or key in deferred or row["question"] in deferred):
            continue
        if field == "Budget":
            # A pricing preference alone leaves the amount for Estimate.
            if (row["quote"] in BUDGET_TERMS or ESTIMATE_FIRST in row["quote"]
                    or not budget_plan(project, None, None)["amount"]):
                continue
        answered.add(field)
    return answered


def question(key, field, prompt, mode="text", options=(), target=None, parent=None):
    return dict(id=key, field=field, prompt=prompt, mode=mode, options=options,
                target=target, parent=parent)


OPTIONS = {
    "Content ownership": ["Client supplies content", "Team supplies content", "Shared responsibility"],
    "Objective": ["Generate enquiries", "Sell products", "Increase bookings", "Showcase work"],
    "Features": ["Contact form", "Search", "Booking", "Online payments", "Customer login"],
    "Deliverables": ["Landing page", "Multi-page website", "Online store"],
    "Budget": ["Fixed cap", "Flexible range", "Request a cost estimate first"],
    "Audience": ["New customers", "Returning customers", "Business buyers", "Internal team"],
    "Deadline": ["Within two weeks", "Within a month", "Flexible launch date"],
    "Technical constraints": ["Use existing hosting", "Team recommends platform", "Use existing CMS"],
    "Acceptance criteria": ["Client walkthrough", "User testing", "Agreed checklist review"],
}

MORE = {
    "Features": "What else should people be able to do?",
    "Deliverables": "Are there any other pages or deliverables you need?",
    "Objective": "What else would you like this project to achieve?",
}


def questions(project, gaps):
    rows = active_rows(project)
    queue = []
    payments = payment_rows(project)
    has_payments = bool(confirmed_payments(project))
    if not has_payments and payments and not any(row["status"] == "Confirmed" for row in payments):
        queue.append(question("payment-required", "Features", "Should customers be able to pay online?",
                              "yesno", ["Yes", "No"], target=payments[0]["id"]))
    later = []
    for followup in pending_followups(project["rows"], project.get("cleaned", project.get("original",""))):
        # Review the core request before asking about sign-in from the original wording.
        if followup["id"] == "login-method" and not any(
            r.get("question") and r["field"] == "Features" for r in rows
        ):
            later.append(followup)
        else:
            queue.append(followup)
    for row in rows:
        if row["field"] == "Other" and row["status"] == "Unclear" and AMBIGUOUS.fullmatch(row["quote"]):
            queue.append(question("clarify-"+row["id"], "Other",
                                  f'What does “{row["quote"]}” mean in this request?', target=row["id"]))
    for gap in sorted(gaps, key=lambda f: (f["name"] not in ROOTS, -f["weight"])):
        field = gap["name"]
        if field == "Design":
            continue  # The dedicated Design step owns both missing and unclear visual preferences.
        unclear = [r for r in rows if r["field"] == field and r["status"] == "Unclear"]
        if unclear:
            for row in unclear:
                if queue and queue[0]["id"] == "payment-required" and row["id"] == queue[0]["target"]:
                    continue
                queue.append(question("clarify-"+row["id"], field,
                                      "What should the brief record for this "+field.lower()+" decision?",
                                      target=row["id"]))
        elif field in ROOTS or not any(r.get("question") == "field-"+field for r in rows):
            prompt = gap["question"]
            if gap["status"] == "Partial" and field in MORE:
                prompt = MORE[field]
            if field == "Technical constraints" and any(q.get("parent") for q in queue + later):
                continue
            queue.append(question("field-"+field, field, prompt))
    at = next((i for i,q in enumerate(queue) if q["field"] not in ROOTS and not q.get("parent")), len(queue))
    queue[at:at] = later
    for q in queue:
        field = q["field"]
        if q["mode"] != "text" or field not in OPTIONS:
            continue
        options = OPTIONS[field]
        known = " ".join(r["quote"] for r in rows if r["field"] == field and r["status"] == "Confirmed")
        if q["target"]:
            q["prompt"] = next(g["question"] for g in gaps if g["name"] == field)
        if field == "Objective" and re.search(r"moderni[sz]|revamp|redesign|make .* modern", project.get("cleaned", project.get("original","")), re.I):
            q["prompt"] = "What should visitors find easier to do?"
            options = ["Find information", "Get in touch", "Book a service", "Buy a product"]
        elif field == "Budget" and known:
            q["prompt"] = "How should we treat the stated budget?"
        elif field == "Deliverables" and re.search(r"pages?|website", known, re.I):
            options = ["Home page", "About page", "Services page", "Gallery page", "Contact page"]
        excluded = {r["quote"].casefold() for r in project["rows"]
                    if r["field"] == field and r["status"] == "Excluded"}
        if field == "Features" and not q["target"]:
            decided = " ".join([known, *excluded])
            for label, pattern in [("Online payments", PAYMENTS), ("Booking", BOOKING), ("Customer login", SIGN_IN)]:
                if pattern.search(decided):
                    excluded.add(label.casefold())
        q.update(mode="multi" if field in ("Features", "Deliverables", "Audience") else "single",
                 options=[v for v in options if v.lower() not in known.lower() and v.casefold() not in excluded])
    for q in queue:
        q["options"] = q["options"][:4]
    domain = business(project.get("cleaned",project.get("original","")),rows)
    if domain in DISCOVERY:
        choices = dict(zip(("Objective","Features","Deliverables","Audience"),DISCOVERY[domain]))
        visitor = {"restaurant":"diners","bakery":"bakery customers","fashion":"shoppers",
                   "hospital":"patients","education":"students","hotel":"guests","donation":"donors",
                   "portfolio":"potential clients","salon":"salon clients"}[domain]
        prompts = {"Features": f"What should {visitor} be able to do?",
                   "Objective": f"What is the main goal of the website for {visitor}?",
                   "Deliverables": f"Which pages will {visitor} need?"}
        for q in queue:
            field=q["field"]
            if q["id"].startswith("field-") and field in choices:
                q["prompt"] = prompts.get(field,q["prompt"])
                known = " ".join(r["quote"] for r in project["rows"]).casefold()
                q["options"]=[v for v in choices[field] if v.casefold() not in known]
            if q["target"] and q["id"].startswith("clarify-") and field in choices:
                q.update(prompt="What should this requirement say?",options=[],mode="text")
        # Leave optional technical details and test planning to the relevant steps.
        queue = [q for q in queue if q["id"] not in ("field-Technical constraints","field-Acceptance criteria","field-Content ownership")]
        if domain=="donation":
            queue=[q for q in queue if q["target"] or q.get("parent") or q["field"] in ROOTS or
                   q["field"] in ("Budget","Deadline") and any(g["name"]==q["field"] and g["status"]=="Missing" for g in gaps)]
            queue.sort(key=lambda q: q["id"]=="donation-manager")
            for q in queue:
                if q["field"]=="Deadline":
                    q["prompt"]="When do you need to launch?"
                if q["id"]=="donation-images":
                    q["options"]=[v for v in q["options"] if not (v=="Photos of donated items" and any(
                        r["quote"]=="Donation type: Money" and r["status"]=="Confirmed" for r in rows))]
    skipped = project.get("deferred", {})
    preferred = project.get("revisit")
    if preferred:
        queue.sort(key=lambda q: q["id"] != preferred)
    return [dict(q, deferred=skipped.get(q["id"])) for q in queue]


def apply_action(project, action, state):
    kind, key = action.kind, action.key
    rows = project["rows"]
    row = next((r for r in rows if r["id"] == key), None)
    text = action.text.strip()
    if kind in ("answer", "edit-answer", "defer", "revisit", "finish-field"):
        reply(project, action, state)
    elif kind == "add-feature":
        option = next((o for o in feature_options(state) if o["key"] == key and not o["selected"]), None)
        if not option:
            raise ValueError("This feature is unavailable. Check the current scope.")
        added = record(project, None, "Features", option["label"], None, None, "Selected in Estimate")
        added["extra"] = key
        if "Features" in project["reviewed"]:
            project["reviewed"].remove("Features")
    elif kind == "finder-type":
        if key != "auto" and key not in state["finder"]["types"]:
            raise ValueError("Choose a project type from the list.")
        project["finder_type"] = key
    elif kind in ("dismiss", "accept", "reject", "defer-suggestion", "revisit-suggestion"):
        suggestion = next((s for s in state["suggestions"] if s["id"] == key), None)
        if not suggestion:
            raise ValueError("This suggestion is no longer available.")
        later = project.setdefault("deferred_suggestions", [])
        if kind == "dismiss":
            project.setdefault("dismissed", []).append(key)
            project.setdefault("dismissed_labels", {})[key] = suggestion["text"]
            if key in later:
                later.remove(key)
            return
        if kind == "defer-suggestion":
            if key in later:
                raise ValueError("This suggestion is already saved for later.")
            later.append(key)
            return
        if key in later:
            later.remove(key)
        elif kind == "revisit-suggestion":
            raise ValueError("This suggestion is already open.")
        if kind == "revisit-suggestion":
            return
        # Use server-owned wording, never a client-supplied quote or field.
        label = "Accepted suggestion" if kind == "accept" else "Rejected suggestion"
        new = record(project, None, suggestion["field"], suggestion["text"], None, None,
                     label, suggestion["question"])
        new["suggestion"] = key
        if kind == "reject":
            new.update(status="Excluded", priority="Won't have")
    elif kind in ("priority","remove"):
        if not row:
            raise ValueError("Unknown scope item.")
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

