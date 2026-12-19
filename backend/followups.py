"""Questions driven by current, confirmed scope. Answers belong to their branch."""
import re

from .context import business, selling, contextual
from .validation import NEGATION, UNCERTAINTY, confirmed_payments, payment_methods_known


BOOKING = re.compile(r"\b(?:bookings?|appointments?|reservations?|book (?:an? )?(?:appointments?|tables?|rooms?|class|classes|slots?))\b", re.I)
BOOKING_KIND = re.compile(r"\b(?:tailoring appointments?|doctor (?:appointments?|consultations?)|measurement appointments?|classes|class|tables?|rooms?|visits?|styling sessions?)\b", re.I)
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


FOLLOW_UPS.update({
    "login-audience": ("Login access", "Who needs to sign in?", "single",
                       ["Customers", "Staff", "Both customers and staff"]),
    "search-filters": ("Search filters","How should customers search?","multi",[]),
    "catalogue": ("Product information","Which product details should shoppers see?","multi",["Photos","Sizes and colours","Prices","Stock availability"]),
    "checkout": ("Checkout","How should customers complete their order?","single",["Pay online","Cash on delivery","Pay on collection","Request an invoice"]),
    "delivery": ("Fulfilment","How should orders reach customers?","multi",["Home delivery","Store collection","Digital delivery"]),
    "orders": ("Order management","How will your team manage orders?","single",["Email notifications","Store dashboard","Existing order system"]),
    "registration": ("Registration","How should customers create an account?","multi",["Email","Phone number","Google account"]),
    "dashboard": ("Dashboard audience","Who will use the dashboard?","single",["Customers","Staff","Both"]),
    "notices": ("Notifications","Which updates should customers receive?","multi",["Status changes","Reminders","New messages"]),
    "products": ("Product updates","Who should update product information?","multi",["Store staff","Agency","Existing inventory system"]),
})

RULES = {
    "search-filters": (r"search|filters?",r"filter(?:s|ed)? by|search by|by (?:size|colour|color|price|fabric)"),
    "registration": (r"registration|register|sign up",r"register (?:with|by|using)|registration via"),
    "dashboard": (r"dashboard",r"(?:staff|admin|customer|patient|student) dashboard"),
    "notices": (r"notifications?",r"(?:order|status|booking|appointment) notifications?"),
    "products": (r"product management|manage products",r"(?:team|staff|admin) (?:will )?manage products"),
    "delivery": (r"delivery|shipping",r"home delivery|pick[ -]?up|collection|courier|digital delivery"),
}
STORE_RULES = {
    "catalogue": r"product (?:information|details|photos)|variants?|sizes? and colou?rs?",
    "checkout": r"pay online|payments?|cash on delivery|upi|cards?|bank transfer|pay on collection",
    "delivery": RULES["delivery"][1],
    "orders": r"order management|manage orders|order dashboard|order notifications",
}


def branches(rows, original=""):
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
    domain = business(original, rows)
    if confirmed_payments({"rows": roots}) and not payment_methods_known(roots):
        active["payment-methods"] = "payments"
    if BOOKING.search(features):
        specific = BOOKING_KIND.search(features)
        answer = next((r for r in rows if r["status"] == "Confirmed" and
                       r.get("question") == "booking-kind" and r.get("parent")), None)
        if not specific:
            active["booking-kind"] = "booking-" + domain
        if (specific or answer) and not CONFIRMATION.search(known):
            active["booking-confirmation"] = specific.group().casefold() if specific else answer["source"]
    if (SIGN_IN.search(features) and domain == "restaurant"
            and not re.search(r"\b(?:customers?|guests?|staff|admin|employees?)\b", original+" "+features, re.I)):
        active["login-audience"] = "restaurant-login"
    if SIGN_IN.search(features) and not METHOD.search(known):
        active["login-method"] = "login"
    evidence = known + " " + original
    for key, (trigger, decided) in RULES.items():
        if re.search(r"\b(?:" + trigger + r")\b",features,re.I) and not re.search(decided,evidence,re.I):
            active[key] = key + "-" + domain
    if selling(original, rows):
        for key, decided in STORE_RULES.items():
            if not re.search(decided,evidence,re.I):
                active[key] = "store-" + key
    if any(r.get("question")=="checkout" and r["status"]=="Confirmed" and "Pay online" in r["quote"] for r in rows) and "checkout" in active and not payment_methods_known(roots):
        active["payment-methods"] = "store-checkout"
    return active


def pending_followups(rows, original=""):
    answered = {r.get("question") for r in rows if r.get("parent") and r["status"]=="Confirmed"}
    for key, parent in branches(rows, original).items():
        if key in answered:
            continue
        label, prompt, mode, options = FOLLOW_UPS[key]
        prompt, options = contextual(key, business(original, rows), rows, prompt, options)
        yield dict(id=key, field="Technical constraints", prompt=prompt, mode=mode,
                   options=options, target=None, parent=parent, topic=label)


def reconcile(project, evidence_rows, previous, previous_text=None):
    """Retire stale answers from scope, keeping their original interview sources."""
    original = project.get("cleaned", project.get("original",""))
    before, after = branches(previous, previous_text or original), branches(evidence_rows, original)
    changed = {key for key in FOLLOW_UPS if key not in after or before.get(key) != after[key]}
    if "booking-kind" in after and "booking-kind" in changed:
        changed.add("booking-confirmation")
    if not changed:
        return
    project["rows"] = [r for r in project["rows"]
                       if not (r.get("parent") and r.get("question") in changed)]
    for key in changed:
        project.get("deferred", {}).pop(key, None)
