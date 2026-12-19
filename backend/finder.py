"""Suggest questions from local project templates. A match never confirms scope."""
import re
from typing import NamedTuple

from .context import business, selling
from .validation import NEGATION, REFERENCE_ONLY, UNCERTAINTY, clauses

PREFERENCES = {"dismiss", "finder-type", "defer-suggestion", "revisit-suggestion"}


class Idea(NamedTuple):
    key: str
    text: str
    question: str
    mentions: str
    field: str = "Features"


class Template(NamedTuple):
    label: str
    trigger: str
    ideas: tuple[Idea, ...]


CONTACT = Idea("contact-form", "Contact form",
               "Should visitors be able to send an enquiry directly from the site?",
               r"contact(?: us)?(?: page| form)?|enquir(?:y|ies)|inquir(?:y|ies)|get in touch|message form")
RECOVERY = Idea("password-recovery", "Password recovery for customer accounts",
                "If someone forgets their password, should they be able to reset it themselves?",
                r"passwords? (?:reset|recovery)|(?:reset|recover|forgot|forgotten) (?:\w+ )?passwords?|passwordless")

TEMPLATES = {
    "store": Template("Online store",
        r"e[ ‑-]?commerce|online (?:[\w'-]+ ){0,2}(?:shop|store|shopping)|web[ -]?shop|shopping cart|checkout|"
        r"(?:clothing|fashion|retail|grocery) (?:store|shop)|(?:store|shop) website|"
        r"(?:sell|selling|buy|order)(?: [\w'-]+){0,5} online|(?:shop|store) online|shopify",
        (
            Idea("returns-policy", "Returns policy page",
                 "Should shoppers be able to check which items they can return and how long they have?",
                 r"returns?|refunds?|exchanges?", "Deliverables"),
            Idea("shipping-rules", "Shipping rules by destination at checkout",
                 "Should checkout calculate delivery costs based on where an order is going?",
                 r"shipping|delivery|postage|local pick[ -]?up|pick[ -]?up only|digital (?:goods|downloads?|products?)"),
            Idea("admin-panel", "Admin panel for managing orders",
                 "Does your team need a place to view orders and update their status?",
                 r"admin(?:istrator)?(?: panel| dashboard| portal)?|back[ -]?office|manage (?:\w+ )?orders|order management"),
            Idea("stock-tracking", "Stock tracking",
                 "Should the store track what’s in stock so customers can see when an item sells out?",
                 r"stocks?|inventory|sold out|availability|digital (?:goods|downloads?|products?)"),
        )),
    "booking": Template("Bookings",
        r"bookings?|reservations?|appointments?|book (?:an? )?(?:table|slot|room|session|visit|class)",
        (
            Idea("availability", "Availability calendar",
                 "Should customers see available times before they choose a slot?",
                 r"availabilit(?:y|ies)|calendar|(?:free|available|open) (?:time|date|slot)s?|time slots?"),
            Idea("reschedule", "Self-service rescheduling",
                 "Should customers be able to move an appointment to another available time?",
                 r"reschedul\w*|(?:change|move|edit) (?:\w+ ){0,3}(?:dates?|times?|bookings?|reservations?|appointments?)"),
            Idea("cancellation", "Online cancellations",
                 "Should customers be able to cancel a reservation without contacting your team?",
                 r"cancel\w*"),
            Idea("reminders", "Appointment reminders",
                 "Should customers get a reminder before their appointment?",
                 r"remind\w*|notifications?|alerts?"),
        )),
    "portfolio": Template("Portfolio",
        r"portfolios?|showcas(?:e|ing) (?:my |our )?(?:work|projects|photography|artwork)",
        (
            Idea("gallery", "Project gallery",
                 "Should visitors be able to browse examples of your work in a gallery?",
                 r"galler(?:y|ies)|project grid|work samples?|showreel"),
            Idea("case-studies", "Project case study pages",
                 "Does each featured project need a page explaining your role and the result?",
                 r"case stud(?:y|ies)|project (?:details?|pages?|stories)", "Deliverables"),
            CONTACT,
        )),
    "business": Template("Business website",
        r"(?:business|company|corporate|agency|small business) (?:site|website)|"
        r"(?:website|site) for (?:my |our |a |an )?(?:[\w'-]+ ){0,3}(?:business|company|agency|firm)",
        (
            CONTACT,
            Idea("services", "Services page",
                 "Would customers benefit from a page explaining what you offer?",
                 r"services?|our work|what we do|offerings?", "Deliverables"),
            Idea("testimonials", "Customer testimonials",
                 "Should visitors see feedback from previous customers before they contact you?",
                 r"testimonials?|reviews?|customer feedback|client feedback|ratings?", "Deliverables"),
        )),
}


def detect(project):
    # Read the full request because extraction can shorten “online store” to “website”.
    # Confirmed edits and interview answers can also establish a project type.
    texts = [project.get("cleaned", project.get("original",""))]
    texts.extend(r["quote"] for r in project["rows"] if r["status"] == "Confirmed"
                 and r["source"] != "original" and not r.get("suggestion")
                 and r["field"] in ("Objective", "Features", "Deliverables", "Other"))
    excluded = "\n".join(r["quote"] for r in project["rows"] if r["status"] == "Excluded"
                         and not r.get("suggestion"))
    eligible = {}
    for key, template in TEMPLATES.items():
        pattern = re.compile(r"\b(?:" + template.trigger + r")\b", re.I)
        if not pattern.search(excluded):
            eligible[key] = pattern
    matches = {}
    for text in texts:
        for clause in clauses(re.sub(r"\b(?:but|however)\b", ";", text, flags=re.I)):
            phrase = clause.group()
            if REFERENCE_ONLY.search(phrase) or UNCERTAINTY.search(phrase):
                continue
            for key, pattern in eligible.items():
                if key in matches:
                    continue
                match = pattern.search(phrase)
                if not match or NEGATION.search(phrase[:match.start()]):
                    continue
                if re.match(r"\s+(?:is |are )?(?:not needed|not required|excluded|out of scope)\b",
                            phrase[match.end():], re.I):
                    continue
                matches[key] = match.group()
    if len(matches) > 1:
        matches.pop("business", None)
    return matches


def find_missing(project):
    rows = project["rows"]
    domain = business(project.get("cleaned", project.get("original","")),rows)
    selected = project.get("finder_type", "auto")
    detected = detect(project)
    profiles = list(detected) if selected == "auto" else [selected]
    meta = dict(selected=selected, detected=detected, version=project.get("finder_version", 0),
                types={key: t.label for key, t in TEMPLATES.items()})
    if selected == "auto" and domain=="fashion" and not selling(project.get("cleaned", project.get("original","")),rows):
        profiles = [p for p in profiles if p != "store"]
        detected.pop("store",None)
    candidates = [(key, idea) for key in profiles for idea in TEMPLATES[key].ideas]
    if domain == "restaurant" and selected == "auto":
        dining = (
            Idea("dining-menu", "Menu with photos and prices", "Let guests compare dishes and prices before they visit.", r"menu|price list"),
            Idea("diet", "Dietary and allergen labels", "Help guests check ingredients before choosing a dish.", r"allergens?|dietary|ingredients?"),
            Idea("location-hours", "Opening hours and directions", "Help visitors plan a trip and open directions on their phone.", r"directions|map|opening hours|location"),
            Idea("specials", "Today's specials", "Give staff a place to highlight limited-time dishes.", r"specials?|limited.time dishes"),
            Idea("guest-feedback", "Guest reviews", "Show first-time visitors what regulars recommend.", r"reviews?|testimonials?"),
        )
        candidates = [("restaurant", idea) for idea in dining] + [
            pair for pair in candidates if pair[1].key not in ("testimonials","location","map")]
    if domain=="fashion" and selected=="auto":
        candidates = [("fashion",idea) for idea in (
            Idea("wishlist","Wishlist","Let shoppers save their favourite pieces.",r"wish ?lists?|save favou?rites"),
            Idea("sizes","Size recommendations","Help shoppers choose the right fit.",r"size (guide|recommendations?)"),
            Idea("reviews","Customer reviews","Help visitors compare real experiences.",r"reviews?|testimonials?"),
            Idea("outfits","Outfit recommendations","Show customers which pieces go together.",r"outfits?"),
        )] + [pair for pair in candidates if pair[1].key!="testimonials"]
    if any(r["field"] == "Features" and r["status"] == "Confirmed"
           and re.search(r"\b(?:log[ -]?in|sign[ -]?in)\b", r["quote"], re.I)
           and not NEGATION.search(r["quote"]) for r in rows):
        candidates.append(("accounts", RECOVERY))

    if domain=="donation" and selected=="auto":
        candidates=[("donation",Idea("donor-history","Donation history","Can donors view their previous donations?",r"donation history|past donations")),
                    ("donation",Idea("donor-receipt","Donation acknowledgements","Should donors receive a confirmation?",r"receipts?|acknowledgements?")),
                    ("donation",Idea("campaign-progress","Campaign progress indicators","Should visitors see progress towards the campaign goal?",r"campaign progress|progress indicators?"))]

    # A mention (including an exclusion or an unclear request) belongs in Review.
    # Never infer requirements from design inspiration, scratchpad notes or stale answers.
    mentions = "\n".join([project.get("cleaned", project.get("original","")), *(r["quote"] for r in rows if not r.get("visual"))])
    handled = {r.get("suggestion") for r in rows} | set(project.get("dismissed", []))
    deferred = project.get("deferred_suggestions", [])
    suggestions = []
    for profile, idea in candidates:
        if idea.key in handled or idea.field in project.get("not_applicable", {}):
            continue
        if re.search(r"\b(?:" + idea.mentions + r")\b", mentions, re.I):
            continue
        handled.add(idea.key)
        suggestions.append(dict(id=idea.key, text=idea.text, field=idea.field,
                                question=idea.question, deferred=idea.key in deferred,
                                topic=TEMPLATES[profile].label if profile in TEMPLATES else "Clothing" if profile=="fashion" else "Restaurant" if profile=="restaurant" else "Donations" if profile=="donation" else "Customer login"))
    return meta, suggestions
