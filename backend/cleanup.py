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
    return " ".join(parts)
