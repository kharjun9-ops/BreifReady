"""Conservative English checks for free text. A failed check never creates evidence."""
import re
from .deadlines import CALENDAR_DATE, MONTH, calendar_dates


FILLER = re.compile(
    r"(?:xyz|abc(?:123)?|ntg|blah|test(?:ing)?\d*|dummy|placeholder|loremipsum|"
    r"asd[fghjkl]*|qwer[tyuiop]*|zxc[vbnm]*|hjkl|sdfg|dfgh|jkl|"
    r"([a-z])\1{3,}|([a-z]{2,4})\2{2,})", re.I)
TIMING = re.compile(
    rf"\b(?:{MONTH}|mon(?:day)?|tue(?:sday)?|"
    r"wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|today|tomorrow|tmrw|tmmr|"
    r"hours?|days?|weeks?|weekends?|wks?|fortnights?|months?|years?|quarters?|q[1-4]|spring|summer|autumn|"
    r"fall|winter|flexible|open[- ]ended|asap|soon|quickly|whenever|immediately|"
    r"christmas|diwali|new year|easter|eid|(?:before|after) (?:the )?(?:launch|event|approval)|"
    r"no (?:fixed |hard |specific )?(?:deadline|date|rush|time limit))\b|"
    r"^(?:(?:by|in|before|after) )?(?:(?:the )?end of )?(?:19|20)\d{2}$|"
    r"\b\d+(?:d|wks?|w|mo|months?|weeks?|days?)\b", re.I)

CURRENCY = r"(?:₹|\$|€|£|INR|USD|EUR|GBP|CAD|AUD|rupees?|dollars?)"
AMOUNT = r"(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?"
MONEY_ONLY = re.compile(
    rf"(?:(?:my |our )?budget(?: is| of)?\s*:?\s*)?(?:{CURRENCY}\s*[\d,.]+[km]?|[\d,.]+[km]?\s*{CURRENCY})", re.I)
TIME_ONLY = re.compile(
    r"(?:(?:in|within|after) )?(?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten) *"
    r"(?:working |business )?(?:hours?|days?|weeks?|wks?|months?|years?)|(?:by )?(?:today|tomorrow|next (?:week|month|year))", re.I)
BUDGET_TERMS = re.compile(
    r"\b(?:flexible|fixed|estimate|quote|negotiable|no (?:set |fixed )?budget|"
    r"thousand|lakhs?|crores?|million|unlimited|open to|discuss)\b", re.I)
HINTS = {
    "Audience": "Who is this for? Try “local families” or “students aged 18–25”.",
    "Objective": "What should the project achieve? Try “increase online orders”.",
    "Features": "What should users be able to do? Try “book an appointment”.",
    "Deliverables": "Which pages or items do you need? Try “a home page and a contact page”.",
    "Content ownership": "Who will supply the content? Try “our team will provide the photos”.",
    "Technical constraints": "Describe the requirement or choose an option for this question.",
    "Acceptance criteria": "How will you check the result? Try “review the checklist together”.",
}


def deadline_error(text, has_choice=False):
    try:
        dates = calendar_dates(text)
    except ValueError as error:
        return str(error)
    if re.search(r"(?<![\w.-])(?:[-−]\s*\d+|0+|zero|minus \d+)\s*(?:days?|weeks?|months?|years?|hours?|wks?)\b",
                 text, re.I) and not re.search(r"\d\s*[-−]\s*\d+\s*(?:days?|weeks?|months?|years?|hours?)\b", text, re.I):
        return "Use a positive duration, or choose a specific date."
    if not dates and (MONEY_ONLY.fullmatch(text) or (not has_choice and not TIMING.search(text))):
        return "When do you need it? Try “within two weeks”, a date, or “flexible”."
    return None


def budget_error(text, has_choice=False):
    hint = "Enter an amount with its currency, or tell us if you need an estimate first."
    if TIME_ONLY.fullmatch(text) or CALENDAR_DATE.fullmatch(text):
        return hint
    if re.search(rf"(?:^|{CURRENCY}\s*|\s)(?:[-−]\s*|minus\s+)(?:{CURRENCY}\s*)?\d", text, re.I) and not re.search(
            rf"\d\s*[-−]\s*(?:{CURRENCY}\s*)?\d", text, re.I):
        return "Use a positive budget amount."
    amounts = re.findall(r"\d+(?:[.,]+\d+)*", text)
    if not amounts:
        return None if has_choice or BUDGET_TERMS.search(text) else hint
    if not all(re.fullmatch(AMOUNT, n) for n in amounts):
        return "Check the separators in the amount. Try ₹50,000 or 50000."
    if not any(c in "123456789" for n in amounts for c in n):
        return "Use a positive budget amount or request an estimate first."
    if not (re.search(CURRENCY, text, re.I) or BUDGET_TERMS.search(text)
            or re.search(r"\b(?:budget|spend|afford|under|between|up to|around|about|maximum|limit|cap)\b", text, re.I)
            or re.fullmatch(r"[\d,.]+\s*[km]?(?:\s*(?:to|[-–])\s*[\d,.]+\s*[km]?)?", text, re.I)):
        return hint
    return None


def placeholder(text):
    value = text.casefold().strip(" \t\r\n.,!?")
    return not any(c.isalnum() for c in value) or bool(FILLER.fullmatch("".join(value.split())))


def answer_error(field, text, *, choices=(), question=None):
    text = text.strip().rstrip(".!").strip()
    if placeholder(text):
        return "Please describe what you need in a few words, or choose an option."
    if field == "Deadline":
        return deadline_error(text, bool(choices))
    if field == "Budget":
        return budget_error(text, bool(choices))
    if question == "payment-required" and choices:
        negative = re.search(r"^no$|\b(?:no|without|do not|don['’]t|exclude) (?:\w+ ){0,3}payments?\b", text, re.I)
        positive = re.search(r"^yes$|^(?:include|accept|allow|enable|require) online payments?\b", text, re.I)
        if ("Yes" in choices and negative) or ("No" in choices and positive):
            return "Your selection and reply disagree. Check whether to include online payments."
    if field in HINTS:
        date_only = CALENDAR_DATE.fullmatch(re.sub(r"^(?:by|on|due by) ", "", text, flags=re.I))
        if MONEY_ONLY.fullmatch(text) or TIME_ONLY.fullmatch(text) or date_only:
            return HINTS[field]
        if not choices and (text.isdecimal() or text.casefold() in {"yes", "no", "ok", "okay", "sure", "fine"}):
            return HINTS[field]
    if field in ("Features", "Deliverables", "Objective") and not choices and text.casefold() in {"nothing else", "none"}:
        return "Describe what to include. If the list is finished, choose “Nothing else to add” when available."
    return None
