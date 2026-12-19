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
    "donation-kind": ("Donation type","What types of donations will you accept?","single",["Money","Physical items","Money and physical items"]),
    "donation-images": ("Image purpose","What are the uploaded images for?","single",["Proof of donation","Photos of donated items","Supporting documents"]),
    "donation-money": ("Donation payments","How will people donate money?","single",["Online payment","Bank transfer","Both methods"]),
    "donation-items": ("Item collection","How will you collect donated items?","single",["Home pickup","Collection centre","Both methods"]),
    "donation-manager": ("Donation management","Who will manage donation requests?","single",["Administrator","Organisation staff","Both teams"]),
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
    if domain=="donation" and roots:
        choice = next((r["quote"] for r in rows if r.get("question")=="donation-kind" and r["status"]=="Confirmed"),original)
        money = re.search(r"\b(?:money|monetary|cash|financial|funds?)\b",choice,re.I)
        items = re.search(r"\b(?:physical items|clothes|clothing|food|goods|books|toys)\b",choice,re.I)
        if choice==original and NEGATION.search(choice):
            # A declined donation method is not an affirmative selection.
            money = items = None
        if (not money and not items) or choice!=original:
            active["donation-kind"]="donation"
        if re.search(r"upload",features,re.I) and not re.search(r"proof of donation|donated items|supporting documents|profile (?:photo|image)",original,re.I):
            active["donation-images"]="donation"
        if money and not re.search("bank transfer|online payment",original,re.I):
            active["donation-money"]="donation"
        if items and not re.search("pickup|collection cent",original,re.I):
            active["donation-items"]="donation"
        if not re.search(r"(?:admin|staff|team).*manag",original,re.I):
            active["donation-manager"]="donation"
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
    if domain!="donation" and SIGN_IN.search(features) and not METHOD.search(known):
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
