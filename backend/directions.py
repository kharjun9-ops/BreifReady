"""Local reference art and suggestions. Only approved slide settings become evidence."""
import re

COLLECTIONS = {
    'bakery': (
        r'baker(?:y|ies|s)?|patisserie|pastry|pastries|cakes?|cupcakes?|bread|bakeshop',
        ['Rustic sourdough', 'French pâtisserie', 'Chocolate atelier', 'Modern artisan', 'Playful cupcakes',
         'Cinnamon swirl', 'Parisian loaves', 'Berry cookies', 'Glazed donuts', 'Cheesecake café']),
    'jewellery': (
        r'jewel(?:lery|ry|ery)|jewell?ers?|diamonds?|gemstones?|necklaces?',
        ['Black & gold', 'Royal emerald', 'Pearl minimalism', 'Rose gold', 'Vintage sapphire',
         'Golden links', 'Ruby glow', 'Sculpted silver', 'Warm amber', 'Diamond couture']),
    'technology': (
        r'tech(?:nology|nologies)?|ai|robotics?|software|saas|artificial intelligence|cybersecurity|it services',
        ['AI & robotics', 'Neon circuitry', 'Minimal SaaS', 'Glass technology', 'Orbital tech',
         'Human & machine', 'Fibre optics', 'Virtual reality', 'AI processors', 'Space systems']),
}

STYLES = {
    'Luxury': ['Gold silk', 'Pearl glass', 'Ivory gallery', 'Velvet forms', 'Marble atelier'],
    'Minimal': ['Quiet space', 'Pure glass', 'Fine lines', 'Soft forms', 'Pastel studio'],
    'Playful': ['Paper shapes', 'Bubble pop', 'Night sparkle', 'Colour burst', 'Candy forms'],
    'Vintage': ['Heritage', 'Crystal', 'Gilded', 'Retro pop', 'Art deco'],
    'Modern': ['Minimal', 'Glass layers', 'Dark elegance', 'Bold type', 'Soft 3D'],
}
EXTRA = ['Botanical', 'Paper craft', 'Ocean waves', 'Sculptural', 'Emerald marble']


def _match(original):
    text = re.sub(r'\b(?:not|no|avoid|without)\s+(?:a |an )?[\w-]+', '', original.lower())
    mood = re.search(r'\b(classy|luxury|premium|elegant|minimal\w*|playful|vintage|modern\w*|rustic|bold|corporate|professional|dark|retro|colourful|colorful)\b', text)
    style = mood[1].capitalize() if mood else ''
    if style.startswith('Modern'):
        style = 'Modern'
    if style.startswith('Minimal'):
        style = 'Minimal'
    if style in ('Premium', 'Elegant'):
        style = 'Luxury'
    for key, (pattern, names) in COLLECTIONS.items():
        if re.search(r'\b(?:' + pattern + r')\b', text):
            return dict(collection=key, topic=f'{style} {key}'.strip(), style=style, names=names)

    # Keep unfamiliar subjects in the design suggestions without an industry picker.
    subject = re.split(r'[.!?,;\n]|\b(?:with|that|including|where|featuring|and|to)\b', text)[0]
    subject = re.sub(r'\b(?:i|we|a|an|the|my|our|for|need|want|create|build|make|please|me|us|website|site|web|page|pages|app|redesign|online|store|of|shop|business|modern\w*|one|two|three|four|five|six|seven|eight|nine|ten|quickly|\d+)\b', '', subject)
    if mood:
        subject = subject.replace(mood[1], '')
    subject = ' '.join(re.findall(r"[\w]+", subject)[:3])[:30]
    topic = f'{style} {subject}'.strip() or 'Website'
    names = STYLES.get(style, STYLES['Modern']) + EXTRA
    return dict(collection='studio', topic=topic, style=style,
                names=[f'{name} · {topic}' for name in names])

# Website copy is illustrative only. It never enters the confirmed requirements.
PROFILES = {
    'hotel': ('Hotel', 'Rooms', 'Amenities', 'Check availability', 'Stay with us', ['Suites|Dining|Experiences']),
    'portfolio': ('Portfolio', 'Projects', 'Studio', 'View work', 'Selected work', ['Projects|Process|Collaborations']),
    'fashion': ('Clothing', 'Shop', 'Product Details', 'Shop the collection', 'New arrivals',
                ['Merino knit|Linen shirt|Day dress', 'Cobalt hoodie|Cargo pants|Box tee',
                 'Ivory knit|Camel coat|Silk blouse', 'Poplin shirt|City jacket|Slip dress', 'Lime knit|Blue denim|Citrus dress']),
    'restaurant': ('Dining', 'Menu', 'Reservations', 'Book a table', 'From the kitchen', ['Seasonal plates|Dinner menu|Our specials']),
    'bakery': ('Bakery', 'Menu', 'Orders', 'Explore the menu', 'Fresh today', ['Breads|Pastries|Cakes']),
    'jewellery': ('Jewellery', 'Shop', 'Product Details', 'Shop the collection', 'Signature pieces', ['Fine jewellery|Gifts|Our favourites']),
    'technology': ('Technology', 'Solutions', 'Pricing', 'Request a demo', 'Explore solutions', ['Automation|Analytics|Infrastructure']),
    'health': ('Healthcare', 'Services', 'Appointments', 'Book a visit', 'Patient care', ['Our doctors|Consultations|Our facilities']),
    'education': ('Education', 'Courses', 'Admissions', 'Find a course', 'Student life', ['Campus|Learning|Community']),
    'property': ('Real estate', 'Listings', 'Property Details', 'Explore homes', 'Featured listings', ['For sale|For rent|New listings']),
}

INDUSTRIES = {
    'hotel': r'hotels?|resorts?|lodging|hostels?|guesthouses?',
    'portfolio': r'portfolio|photography|photographers?',
    'fashion': r'clothing|fashion|apparel|clothes|streetwear|menswear|womenswear|boutique|garments?|outfits?|t-shirts?',
    'restaurant': r'restaurants?|dining|caf[eé]|bistro|pizzeria|eatery|catering|food delivery',
    'health': r'health ?care|hospitals?|clinics?|doctors?|dentists?|dental|medical|physiotherapy',
    'education': r'education|schools?|college|university|courses?|academy|learning|tutoring',
    'property': r'real estate|realtors?|properties|property|apartment[s]?|housing',
}

FASHION = ['Minimal Fashion', 'Streetwear', 'Dark Elegance', 'Contemporary Fashion', 'Trendy Fashion',
           'Linen journal', 'City uniform', 'Evening edit', 'Gallery collection', 'Summer lookbook']


def directions(original):
    result = _match(original)
    text = re.sub(r"\b(?:not|no|avoid|without)\s+(?:a |an )?[\w-]+", "", original.lower())
    key = result['collection']
    for industry, pattern in INDUSTRIES.items():
        if re.search(r'\b(?:' + pattern + r')\b', text):
            if key in ('bakery', 'jewellery'):
                break
            key = industry
            label = PROFILES[key][0]
            result.update(collection=key, topic=(result['style'] + ' ' + label).strip(),
                          names=FASHION if key == 'fashion' else
                          [f'{name} · {label}' for name in STYLES.get(result['style'], STYLES['Modern']) + EXTRA])
            break
    if key == 'restaurant' and result['style'] in ('Classy','Luxury'):
        result['names'] = ['Luxury Fine Dining', 'Modern Elegance', 'Classic Bistro',
                           'Rustic Sophistication', 'Contemporary Culinary', 'Supper Club',
                           'Garden Terrace', 'Chef’s Journal', 'Wine Cellar', 'Private Dining']
    elif key in ('hotel','portfolio','health','restaurant','education','property'):
        subject = 'photography' if key=='portfolio' and 'photography' in text else PROFILES[key][0]
        result['names'] = [f"{name} · {result['style']} {subject}".replace("  ", " ")
                           for name in ('Signature', 'Open Space', 'Heritage', 'Natural Light', 'Spotlight',
                                        'The Edit', 'Panorama', 'Inside Stories', 'Portrait', 'Showcase')]
    topic = result['topic']
    if key in PROFILES:
        _, section, detail, action, shelf, groups = PROFILES[key]
        pages = ['Home', section, detail, 'About Us', 'Contact']
    else:
        section, detail, action, shelf = 'Services', 'Gallery', 'Get in touch', 'Explore ' + topic
        groups = ['Our work|Our approach|Meet the team']
        pages = ['Home', 'About', section, detail, 'Contact']
    if re.search(r'\b(shop|sell|online store|e-?commerce|shopping cart)\b', text) and key == 'studio':
        pages = ['Home', 'Shop', 'Product Details', 'About Us', 'Contact']
        action, shelf, groups = 'Shop now', 'New arrivals', ['Bestsellers|New in|Collections']
    elif re.search(r'\b(bookings?|appointments?|reservations?)\b', text):
        action = 'Book now'
    elif re.search(r'\b(portfolio|showcase)\b', text):
        action, shelf = 'View work', 'Selected projects'
    result.update(pages=pages, action=action, shelf=shelf, groups=[group.split('|') for group in groups])
    return result
