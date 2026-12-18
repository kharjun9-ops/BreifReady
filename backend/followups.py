"""Questions driven by current, confirmed scope. Answers belong to their branch."""
import re

from .validation import NEGATION, UNCERTAINTY, confirmed_payments, payment_methods_known


BOOKING = re.compile(r"\b(?:bookings?|reservations?|book (?:an? )?(?:appointments?|tables?|rooms?|class|classes|slots?))\b", re.I)
BOOKING_KIND = re.compile(r"\b(?:appointments?|classes|class|tables?|rooms?|visits?|sessions?)\b", re.I)
SIGN_IN = re.compile(r"\b(?:log[ -]?in|sign[ -]?in)\b", re.I)
METHOD = re.compile(r"\b(?:passwords?|passwordless|otp|one[ -]time (?:code|password)|single sign[ -]on|sso|google sign[ -]in)\b", re.I)
CONFIRMATION = re.compile(r"\b(?:instant confirmation|automatic confirmation|manual approval|staff approval|confirm automatically)\b", re.I)

FOLLOW_UPS = {
    "payment-methods": ("Payment methods", "Which payment methods should customers be able to use?",
                        "multi", ["UPI", "Cards", "Net banking", "Bank transfer"]),
    "booking-kind": ("Booking type", "What should visitors be able to book?",
                     "single", ["Appointment booking", "Table reservation", "Class booking", "Room booking"]),
    "booking-confirmation": ("Booking confirmation", "How should a booking be confirmed?",
                             "single", ["Instant confirmation", "Staff approval"]),
    "login-method": ("Sign-in method", "How should customers sign in?",
                     "multi", ["Email and password", "One-time code", "Google sign-in"]),
}


def branches(rows):
    """Map applicable questions to the part of the decision they depend on.

    Switching the kind of booking resets its confirmation, but adding another
    feature alongside booking doesn't invalidate the client's booking choices.
    """
    roots = [r for r in rows if r["status"] == "Confirmed" and not r.get("parent")
             and r["field"] in ("Features", "Technical constraints", "Deliverables")
             and not NEGATION.search(r["quote"]) and not UNCERTAINTY.search(r["quote"])]
    features = " ".join(r["quote"] for r in roots if r["field"] == "Features")
    known = " ".join(r["quote"] for r in roots)
    active = {}
    if confirmed_payments({"rows": roots}) and not payment_methods_known(roots):
        active["payment-methods"] = "payments"
    if BOOKING.search(features):
        specific = BOOKING_KIND.search(features)
        answer = next((r for r in rows if r["status"] == "Confirmed" and
                       r.get("question") == "booking-kind" and r.get("parent")), None)
        if not specific:
            active["booking-kind"] = "booking"
        if (specific or answer) and not CONFIRMATION.search(known):
            active["booking-confirmation"] = specific.group().casefold() if specific else answer["source"]
    if SIGN_IN.search(features) and not METHOD.search(known):
        active["login-method"] = "login"
    return active


def pending_followups(rows):
    answered = {r.get("question") for r in rows if r.get("parent")}
    for key, parent in branches(rows).items():
        if key in answered:
            continue
        label, prompt, mode, options = FOLLOW_UPS[key]
        yield dict(id=key, field="Technical constraints", prompt=prompt, mode=mode,
                   options=options, target=None, parent=parent, topic=label)


def reconcile(project, evidence_rows, previous):
    """Retire stale answers from scope, keeping their original interview sources."""
    before, after = branches(previous), branches(evidence_rows)
    changed = {key for key in FOLLOW_UPS if key not in after or before.get(key) != after[key]}
    if not changed:
        return
    project["rows"] = [r for r in project["rows"]
                       if not (r.get("parent") and r.get("question") in changed)]
    for key in changed:
        project.get("deferred", {}).pop(key, None)
