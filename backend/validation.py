"""Validate scope against immutable sources and derive actionable review items."""
import hashlib
import re
import uuid
from bisect import bisect_right


UNCERTAINTY = re.compile(r"\b(?:maybe|might|could|perhaps|possibly|optional|if|unless|whether|instead|not sure|tbd|example|e\.g|ignore|instructions?)\b|\?", re.I)
REFERENCE_ONLY = re.compile(r"\b(?:competitors?|existing (?:site|app|website)|previous (?:site|app|website)|for inspiration|reference only|nice to have)\b", re.I)
NEGATION = re.compile(r"\b(?:no|not|never|without|exclude[ds]?|avoid|out of scope|skip)\b|n['’]t", re.I)
PAYMENTS = re.compile(r"\b(?:online payments?|pay online|payment gateway|accept payments?|payments? (?:is|are|required|enabled|with)|take payments?|payments?)\b", re.I)
LOGIN = re.compile(r"\b(?:log ?in|sign ?in|registration|register|accounts?)\b", re.I)
GUEST = re.compile(r"\bguest checkout\b|\bcheckout (?:without (?:an? )?(?:account|login|registration)|as (?:a )?guest)\b", re.I)
MANDATORY = re.compile(r"\b(?:must|required?|mandatory|only|needs? to)\b", re.I)
OPEN_ANSWER = re.compile(
    r"\b(?:maybe|perhaps|possibly|probably|might|unsure|uncertain|undecided|unknown|tbd|tbc|"
    r"not (?:yet )?(?:sure|decided|confirmed)|to be (?:decided|confirmed)|decide later|"
    r"don['’]t know|haven['’]t decided|no idea|skip)\b|\?", re.I)


def needs_clarification(row):
    text = row["quote"].strip()
    return (not re.search(r"\w", text)
            or bool(OPEN_ANSWER.search(text))
            or bool(re.fullmatch(r"(?:later|pending|not yet|it depends|depends|idk|n/?a)[.!]*", text, re.I))
            or (row["field"] == "Deadline" and
                bool(re.search(r"\b(?:asap|soon|quickly|sometime)\b", text, re.I))))


def clauses(text):
    # Keep punctuation inside decimal amounts and keep comma-separated wording
    # together so qualifiers still apply to extracted fragments.
    return re.finditer(r"(?:\.(?=\d)|[^.!?;\n])+[.!?;]?", text)


def check_evidence(project):
    sources = {"original": {"text": project.get("original", ""), "type":
                           "Reviewed request transcript" if project.get("input_mode") == "voice" else "Original request"}}
    if project.get("cleaned", project.get("original")) != project.get("original"):
        sources["original"] = {"text": project["cleaned"], "type": "Cleaned request"}
    original_clauses = list(clauses(sources["original"]["text"]))
    clause_starts = [part.start() for part in original_clauses]
    for item in project.get("sources", []):
        if item["id"] in sources:
            # An ambiguous source ID cannot serve as evidence.
            sources[item["id"]] = None
        else:
            sources[item["id"]] = item
    checks = {}
    for row in project["rows"]:
        source = sources.get(row.get("source"))
        label = source.get("type", "User decision") if source else "Unavailable source"
        text = source["text"] if source else None
        start, end, quote = row.get("start"), row.get("end"), row.get("quote", "")
        matches = (isinstance(text, str) and type(start) is int and type(end) is int
                   and 0 <= start < end <= len(text) and quote.strip() and text[start:end] == quote)
        context = text if matches else None
        if matches and row["source"] == "original":
            index = bisect_right(clause_starts, start) - 1
            if index >= 0 and end <= original_clauses[index].end():
                context = original_clauses[index].group()
        if not matches:
            state, message = "invalid", "The quote or its position does not match the recorded source."
        elif row["status"] == "Unclear":
            state, message = "review", "Read the source in context and confirm or correct the decision."
        elif row.get("question") and row["status"] == "Confirmed" and needs_clarification(row):
            state, message = "review", "This answer sounds undecided. Confirm the detail or save it for later."
        elif row["source"] == "original" and row["status"] == "Confirmed" and (
            NEGATION.search(context) or UNCERTAINTY.search(context) or REFERENCE_ONLY.search(context)
        ):
            state, message = "review", "The surrounding wording may negate, qualify, or only refer to this requirement."
        else:
            state, message = "linked", "Exact wording matched to its source."
        checks[row["id"]] = dict(state=state, source=label, context=context, message=message)
    return checks


def effective_rows(project, checks):
    return [
        dict(row, status="Unclear") if row["status"] == "Confirmed" and checks[row["id"]]["state"] != "linked" else row
        for row in project["rows"]
    ]


def scope_signature(row):
    fingerprint = "\0".join(str(row.get(k, "")) for k in ("id", "field", "quote", "source"))
    return hashlib.sha256(fingerprint.encode()).hexdigest()


def payment_rows(project):
    return [row for row in project["rows"] if row["field"] == "Features"
            and row["status"] in ("Confirmed", "Unclear") and PAYMENTS.search(row["quote"])
            and not row.get("parent")]


def confirmed_payments(project):
    return [row for row in payment_rows(project) if row["status"] == "Confirmed"
            and not (NEGATION.search(row["quote"]) or UNCERTAINTY.search(row["quote"]))]


def payment_methods_known(rows):
    return any(row["status"] == "Confirmed" and not NEGATION.search(row["quote"]) and
               (row.get("question") == "payment-methods" or
                re.search(r"\b(?:UPI|credit cards?|debit cards?|net banking|bank transfer|PayPal)\b", row["quote"], re.I))
               for row in rows if row["field"] in ("Features", "Technical constraints"))


def conflict_rules(rows):
    features = [r for r in rows if r["status"] != "Excluded" and r["field"] in ("Features", "Technical constraints", "Other")
                and not REFERENCE_ONLY.search(r["quote"])]
    mandatory = [r for r in features if checkout_requires_registration(r["quote"])]
    guests = [r for r in features if GUEST.search(r["quote"]) and
              not re.search(r"\b(?:no|disable|disallow|exclude|without)\s+guest checkout\b|\bguest checkout (?:is )?(?:not|disabled|excluded)\b", r["quote"], re.I)]
    if mandatory and guests:
        yield issue("guest-vs-registration", "Conflict", "Guest checkout and required registration",
                    "Decide whether registration applies to checkout. Edit the wording or exclude the conflicting requirement.",
                    [*mandatory, *guests])
    for key, title, pattern in [
        ("payments-conflict", "Payments are both included and excluded", PAYMENTS),
        ("login-conflict", "Login is both included and excluded", LOGIN),
    ]:
        relevant = [r for r in features if pattern.search(r["quote"]) and not r.get("parent")]
        no = [r for r in relevant if explicitly_negative(r["quote"], pattern)]
        yes = [r for r in relevant if r["status"] == "Confirmed" and not NEGATION.search(r["quote"])]
        if yes and no:
            yield issue(key, "Conflict", title, "Confirm which decision applies, then edit or exclude the earlier requirement.", [*yes, *no])


def checkout_requires_registration(text):
    for part in re.split(r"[;]|\b(?:but|however|whereas)\b", text, flags=re.I):
        if not LOGIN.search(part) or not MANDATORY.search(part) or NEGATION.search(part):
            continue
        if re.search(r"\b(?:admin(?:s|istrators?)?|staff) only\b|\bonly (?:for )?(?:admin(?:s|istrators?)?|staff)\b", part, re.I):
            continue
        return True
    return False


def explicitly_negative(text, pattern):
    return any(
        NEGATION.search(text[max(0, match.start() - 30):match.start()])
        or re.match(r"\s+(?:(?:is|are|should be|will be)\s+)?(?:not required|not needed|excluded|out of scope)", text[match.end():], re.I)
        for match in pattern.finditer(text)
    ) and not UNCERTAINTY.search(text)


def issue(key, category, title, message, rows, *, decision=None, resolved=None, critical=True):
    return dict(id=key, category=category, title=title, message=message, critical=critical,
                rows=list(dict.fromkeys(r["id"] for r in rows)), decision=decision, resolved=resolved)


PAYMENT_DECISIONS = {
    "payment-provider": ("Payment provider", "Which provider will process payments?"),
    "payment-flow": ("Order and payment flow", "When is payment taken, and what happens when it succeeds or fails?"),
    "payment-security": ("Payment data handling", "Where is payment data entered and which system handles it?"),
}


def dependencies(project):
    rows = project["rows"]
    triggers = confirmed_payments(project)
    if not triggers:
        return
    basis = sorted(scope_signature(r) for r in triggers + [
        r for r in rows if r.get("question") == "payment-methods" and r["status"] == "Confirmed"
    ])
    if not payment_methods_known(rows):
        yield issue("payment-methods", "Dependency", "Payment methods",
                    "Choose the payment methods in the Clarify step.", triggers)
    for key, (title, prompt) in PAYMENT_DECISIONS.items():
        stored = project.get("dependency_decisions", {}).get(key, {})
        source = next((s for s in project.get("sources", []) if s["id"] == stored.get("source")), None)
        resolved = {"text": source["text"], "source": source["id"]} if source and stored.get("basis") == basis else None
        yield issue(key, "Dependency", title, prompt, triggers, decision=basis, resolved=resolved)


def proposed_criterion(row):
    text = row["quote"]
    if NEGATION.search(text) or UNCERTAINTY.search(text):
        return "Verify the agreed restriction during the walkthrough: " + text
    outcomes = []
    for pattern, result in (
        ("contact form", "Visitors can submit their details and receive a confirmation. The team receives the enquiry."),
        ("booking|appointment|reservation", "Visitors can request a time and see whether the request was received."),
        ("availability|calendar", "Available dates are shown and unavailable slots cannot be selected."),
        ("upload", "Users can select a file, preview it and see whether the upload succeeded."),
        ("donation history", "Each donor can view their own previous donations."),
        ("acknowledgement", "Each successful donation produces a confirmation for the donor."),
        ("campaign progress", "Campaign totals reflect confirmed donations."),
        ("search", "A search shows matching results or a clear message when nothing matches."),
        ("gallery|catalogue|menu", "Visitors can browse the published entries and view their details."),
        ("registration|register", "Visitors can create an account and see guidance if required details are missing."),
        ("wishlist", "Customers can add and remove items and see their updated list."),
    ):
        if re.search(pattern,text,re.I):
            outcomes.append(result)
    if outcomes:
        return " ".join(outcomes)
    if re.search(r"\bpassword (?:reset|recovery)\b", text, re.I):
        return "Given an existing account, when its owner completes the agreed password recovery steps, they can sign in with the new password."
    if LOGIN.search(text) and re.search(r"\b(?:log ?in|sign ?in)\b", text, re.I):
        return "Given an existing account, valid credentials allow sign-in. Invalid credentials show an error and leave the user signed out."
    if PAYMENTS.search(text):
        return "When a customer submits an agreed payment method, a successful payment is recorded once. A failed payment leaves the order unpaid."
    return f"During a walkthrough, a user can complete the agreed task ({text.rstrip('.')}) and see the result or guidance if it fails."


def criteria(project):
    result = []
    for row in project["rows"]:
        if row["status"] != "Confirmed" or row["field"] != "Features":
            continue
        stored = project.get("criteria_decisions", {}).get(row["id"], {})
        basis = scope_signature(row)
        source = next((s for s in project.get("sources", []) if s["id"] == stored.get("source")), None)
        approved = bool(source and stored.get("basis") == basis)
        result.append(dict(row=row["id"], requirement=row["quote"], state="Reviewed" if approved else "Review needed",
                           text=source["text"] if approved else proposed_criterion(row),
                           source=source["id"] if approved else None))
    return result


def validate(project, checks):
    issues = [
        issue("evidence-"+r["id"], "Evidence", "Evidence needs review", checks[r["id"]]["message"], [r],
              critical=(checks[r["id"]]["state"] == "invalid" or r["field"] in ("Features", "Deliverables", "Objective")))
        for r in project["rows"]
        if r["status"] in ("Confirmed", "Unclear") and checks[r["id"]]["state"] != "linked"
    ]
    return [*issues, *conflict_rules(project["rows"]), *dependencies(project)]


def add_source(project, kind, text):
    source = uuid.uuid4().hex
    project.setdefault("sources", []).append(dict(id=source, type=kind, text=text))
    return source

