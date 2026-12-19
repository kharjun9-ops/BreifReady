"""Normalize the analysis copy while retaining the original submission separately."""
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
    r"websitte|wevsiet|websute": "website",
    r"web\s+site": "website",
    r"pymts?|paymnts?|payements": "payments",
    r"bookng|boking": "booking",
    r"loggin|log-in|log\s+inn": "login",
    r"shopp?ing basket|shopping bag": "shopping cart",
    r"wish list": "wishlist",
    r"ppl": "people",
    r"shld": "should",
    r"wld": "would",
    r"bcz": "because",
    r"(?<=i )hv|(?<=we )hv": "have",
    r"biz(?=\s+(?:site|website|needs?|requires?))": "business",
    r"(?<=\d )wks?": "weeks",
    r"(?<=\d )dys?": "days",
    r"resturant|restauraant|restaraunt|restaurent|resto": "restaurant",
    r"webiste|wesbite|websit|webstie|websiet": "website",
    r"cloting|clothng|cloathing|clohing": "clothing",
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
AMBIGUOUS = re.compile(r"\b(?:req|cust|pt|br|pos|n)\b", re.I)


def merge_site_requests(text):
    """Combine equivalent standalone site requests without absorbing qualifications."""
    parts = re.split(r"(?<=[.!?])\s+|\n+", text)
    request = r"(?:(?:please|so) )?(?:(?:i|we) (?:need|want)|build|make|create) (?:a |an |my |our )?"
    site = r"(?:website|web site|site|web)"
    subject = r"([a-z]+)(?: business)?"
    pattern = re.compile(request + r"(?:" + site + r" (?:for|on) (?:my |our |a |an )?" + subject +
                         "|" + subject + " " + site + r")( as soon as possible)?[.!]?",re.I)
    aliases = {"cloth":"clothing","clothes":"clothing","apparel":"clothing","cloths":"clothing"}
    seen, result = {}, []
    for part in parts:
        match = pattern.fullmatch(part.strip())
        if match:
            name = (match[1] or match[2]).casefold()
            key = aliases.get(name,name)
            if key in seen:
                i = seen[key]
                if match[3] and not result[i].lower().rstrip(".!").endswith("as soon as possible"):
                    result[i] = result[i].rstrip(".!") + " as soon as possible."
                continue
            seen[key] = len(result)
        result.append(part)
    return "\n".join(result)


def normalize(text):
    # Preserve links and email addresses when expanding informal wording.
    protected = re.compile(r"(?<!\S)(?:(?:https?://|www\.)\S+|[^\s@]+@[^\s@]+)", re.I)
    def expand(fragment):
        fragment = re.sub(r"\b(?:jewelry|jewellry|jewellary|jewelery)\b","jewellery",fragment,flags=re.I)
        for pattern, replacement in CORRECTIONS.items():
            fragment = re.sub(r"\b(?:" + pattern + r")\b", replacement, fragment, flags=re.I)
        return fragment
    pieces, pos = [], 0
    for link in protected.finditer(text):
        pieces.extend([expand(text[pos:link.start()]), link[0]])
        pos = link.end()
    text = "".join([*pieces, expand(text[pos:])])
    text = re.sub(r"\b(the|a|an|my|our|for|to|and|need|want|website|login|please|I)(?:\s+\1)+\b",
                  r"\1", text, flags=re.I)
    text = re.sub(r'(?<=[.!?])(?=[A-Z][a-z]|customers?\b|users?\b|the\b|our\b)', ' ', text)
    text = re.sub(r'(?<=[A-Za-z])[ \t]+n[ \t]+(?=[A-Za-z])',
                  lambda m: m[0] if re.search(r'\b(?:variable|number|parameter|letter|value|column|size|quantity|limit)$',
                                              m.string[:m.start()],re.I) else ' and ', text)
    text = re.sub(r'\bupload image\b(?! of)', 'upload images', text, flags=re.I)
    text = re.sub(r'(website for (?:my |a )?([a-z]+) business)\.\s*(?:build|create) a \2(?: website)? (as soon as possible)\b',
                  r'\1 \3', text, flags=re.I)
    text = re.sub(r"(?<=[a-z])\.(?=(?:build|make|create|we need|i need|please)\s)", ". ", text, flags=re.I)
    text = re.sub(r"\b(as soon as possible|web|website) and (?=(?:customers?|users?|staff|visitors?) (?:must|can|should)\b)",
                  lambda m:m[1]+". ",text,flags=re.I)
    text = clean_request(merge_site_requests(consolidate_site(text)))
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
        # Only merge complete, affirmative feature statements. Keep role,
        # modality, exclusions and additional constraints distinct.
        if re.fullmatch(r"(?:(?:add|include|enable|provide) (?:a |an )?)?(?:wish ?list|saved favourites|stock alerts?|back in stock alerts?|product catalog(?:ue)?|online payments?)[.!]?",part,re.I):
            capability = meaning({"field":"Features","quote":part})
            if capability in seen:
                continue
            seen.add(capability)
        result.append(part)
    return "".join(part + (" " if part.endswith((".", "!", "?")) else "\n")
                   for part in result).rstrip()


def consolidate_site(text):
    """Merge bare industry labels only with matching generic site requests."""
    parts = re.split(r'(?<=[.!?])\s+|\n+|,(?!\d)\s*', text)
    bare = r'(?:build|create|make|i need) (?:a |my )?website'
    business = r'(jewellery|bakery|restaurant|clothing|hotel|education|healthcare|fashion|photography)'
    matches = [(i, re.fullmatch(bare+r' (?:on|for) (?:a |my )?'+business+r'(?: business)?', s.strip(' .!'), re.I))
               for i,s in enumerate(parts)]
    names = {m[1].lower() for _,m in matches if m}
    if len(names)!=1:
        return text
    name=names.pop()
    related=[i for i,m in matches if m or re.fullmatch(bare+'|'+name,parts[i].strip(' .!'),re.I)]
    if len(related)<2:
        return text
    parts[related[0]]=f'Build a website for a {name} business.'
    # Keep unrelated clauses separate, including exclusions and amounts.
    return '\n'.join(s for i,s in enumerate(parts) if i not in related[1:])


def meaning(row):
    value = re.sub(r'\s+', ' ',row['quote'].casefold().strip(' .!'))
    if row['field'] in ('Features','Deliverables'):
        value = re.sub(r'^(?:please )?(?:add|include|provide|require|enable) (?:a |an )?', '',value)
        value = re.sub(r'^(customers?|users?|staff|guests?) (?:must be able to|must|can) ',r'\1 ',value)
        value = re.sub(r'^(customers|users|guests) ',lambda m:m[1][:-1]+' ',value)
        value = re.sub(r'\b(?:log in|sign[ -]?in)\b','login',value)
        value = re.sub(r'\b(?:shopping basket|shopping bag)\b','shopping cart',value)
        value = re.sub(r'\b(?:e-?mail newsletter|newsletter sign[ -]?up)\b','newsletter',value)
        value = re.sub(r'\b(?:reset password|password reset)\b','password recovery',value)
        value = re.sub(r'\b(?:table booking|table reservation)s?\b','table reservation',value)
        value = re.sub(r'^(?:let|allow) (customers?|users?|staff|guests?) (?:to )?',lambda m:m[1].removesuffix('s')+' ',value)
        value = re.sub(r'\b(?:stock notifications?|back[ -]in[ -]stock alerts?)\b','stock alerts',value)
        value = {'saved favourites':'wishlist','wish list':'wishlist','save favourite pieces':'wishlist',
                 'online payment':'online payments','accept online payments':'online payments',
                 'product catalogue':'product catalog','search functionality':'search'}.get(value,value)
        return ('scope',value)
    return row['field'],value


def unique_rows(rows):
    result, seen = [], {}
    for row in rows:
        key = meaning(row), row['status']
        if key in seen:
            seen[key]['related'].append(row['id'])
        else:
            seen[key]=dict(row,related=[])
            result.append(seen[key])
    return result
