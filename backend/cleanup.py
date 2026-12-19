"""Readable intake copy. Never use the transformed text as a source offset."""
import re

REQUEST = r"i (?:want(?: you to (?:make|build|create))?|need|would like) (?:a |an )?website"
BUSINESS = r"(?:[\w-]+ ){0,2}(?:restaurant|bakery|salon|hotel|clinic|boutique|shop|store)"


def clean_request(original):
    parts = []
    previous = None
    website_requested = False
    for sentence in re.split(r"(?<=[.!?])\s+|\n+", original.strip()):
        sentence = re.sub(r"\s+", " ", sentence).strip()
        if not sentence:
            continue
        # Collapse only duplicates and redundant standalone requests. A new
        # qualifier (including another budget or a negation) stays visible.
        bare = re.fullmatch(REQUEST + r"[.!]?", sentence, re.I)
        if bare and website_requested:
            continue
        if re.match(REQUEST + r"\b", sentence, re.I):
            website_requested = True
            if parts and re.fullmatch(REQUEST + r"[.!]?", parts[-1], re.I):
                parts.pop()
        if parts and sentence.rstrip(".").casefold() == previous:
            continue
        previous = sentence.rstrip(".").casefold()
        # Keep the more specific description of the same business.
        sentence = re.sub(r"^" + REQUEST + r" (?:from|for) my (\w+) it should be a (" +
                          BUSINESS + r")(?: that i am making)?(?= i |[.,]|$)",
                          lambda m: "I want a website for my " + m[2] if
                          m[2].lower().endswith(" "+m[1].lower()) else m[0], sentence, flags=re.I)
        if re.match(REQUEST + r"\b", sentence, re.I):
            sentence = re.sub(r"\s+" + REQUEST + r"(?= and add | with |[.!]|$)", "", sentence, flags=re.I)
        sentence = re.sub(r" and add (?:a )?(login|sign[ -]in)(?: credentials?)?\b",
                          r" with \1", sentence, flags=re.I)
        sentence = re.sub(r" and i want (?:the )?theme to be ([\w-]+)[ -]related\b",
                          lambda m: " and a food-inspired theme" if m[1].lower()=="foodie"
                          else " and a "+m[1]+"-related theme", sentence, flags=re.I)
        parts.append(sentence)
    # Preserve clause boundaries in dictated notes with no punctuation.
    return "".join(part + (" " if part.endswith((".", "!", "?")) else "\n")
                   for part in parts).rstrip()


# Only expand shorthand with a clear meaning in the surrounding phrase.
CORRECTIONS = {
    r"resturant|restauraant|restaraunt|restaurent|resto": "restaurant",
    r"webiste|wesbite|websit": "website",
    r"buget|budjet": "budget",
    r"appointement|appt": "appointment",
    r"appts": "appointments",
    r"pls|plz": "please",
    r"asap": "as soon as possible",
    r"cust(?=\s+(?:log\s?in|accounts?|portal|reviews?|registration|access|support|orders?))": "customer",
    r"req(?=\s+(?:a |an |the )(?:website|site|app|booking|payment|login))": "request",
    r"i needs": "I need",
    r"customers? must able": "Customers must be able",
}
AMBIGUOUS = re.compile(r"\b(?:req|cust|pt|br|pos)\b", re.I)


def normalize(text):
    for pattern, replacement in CORRECTIONS.items():
        text = re.sub(r"\b(?:" + pattern + r")\b", replacement, text, flags=re.I)
    text = re.sub(r"\b(the|a|an|my|our|for|to|and|need|want|website|login|please|I)(?:\s+\1)+\b",
                  r"\1", text, flags=re.I)
    text = clean_request(text)
    text = re.sub(r"(^|[.!?] )please ", r"\1Please ", text)
    text = re.sub(r"\b(i|we) req(?=\s)", lambda m: m[1]+" request", text, flags=re.I)
    # Only collapse equivalent standalone site requests with identical subjects.
    seen, result = set(), []
    for part in re.split(r"(?<=[.!?])\s+|\n+", text):
        # The audience and any qualifiers must agree. Staff login, optional
        # access, SSO and negative requests remain independent decisions.
        login = re.fullmatch(
            r"(?:(?:add|include|provide|require) (customer|staff|user|guest) (?:login|sign[ -]in)|"
            r"(customer|staff|user|guest)s? must (?:be able to )?(?:log in|sign in))[.!]?", part, re.I)
        if login:
            capability = ("login", (login[1] or login[2]).casefold())
            if capability in seen:
                continue
            seen.add(capability)
        match = re.fullmatch(
            r"(?:(?:so|please) )?(?:(?:i|we) (?:need|want|would like)|build|create|make) "
            r"(?:(?:a|the|my|our) )?(?:(?:website|site) for (?:my |our |a )?([\w -]+?)|"
            r"([\w -]+?) (?:site|website))[.!]?", part, re.I)
        if match:
            subject = re.sub(r" business$", "", (match[1] or match[2]).casefold())
            if subject in seen:
                continue
            seen.add(subject)
        result.append(part)
    return "".join(part + (" " if part.endswith((".", "!", "?")) else "\n")
                   for part in result).rstrip()
