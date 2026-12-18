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


def directions(original):
    text = re.sub(r'\b(?:not|no|avoid|without)\s+(?:a |an )?[\w-]+', '', original.lower())
    mood = re.search(r'\b(luxury|premium|elegant|minimal\w*|playful|vintage|modern\w*|rustic|bold|corporate|professional|dark|retro|colourful|colorful)\b', text)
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
