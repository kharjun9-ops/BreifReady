"""Business context, separate from evidence-backed feature selection."""
import re

DOMAINS = {
    'donation': r'donations?|charity|fundraising|nonprofit',
    'bakery': r'bakery|bakeries|bakers?',
    'fashion': r'clothes|clothing|apparel|fashion|tailor(?:ing)?|boutique|garments?',
    'restaurant': r'restaurants?|dining|bistro|café|cafe|pizzeria',
    'hospital': r'hospitals?|health ?care|doctors?|clinic|dental|dentist|medical',
    'hotel': r'hotels?|lodging|resort|guesthouse|hostel',
    'education': r'school|class(?:es)?|university|education|academy|courses?',
    'salon': r'salon|barber|spa',
    'portfolio': r'portfolio|photographer|photography',
}
BOOKINGS = {
    'donation': ['Donation pickup','Drop-off slot','Volunteer session'],
    'bakery': ['Cake tasting','Custom order consultation','Collection slot'],
    'fashion': ['Tailoring appointments','Personal styling sessions','In-store fittings','Measurement appointments'],
    'restaurant': ['Table reservation','Private dining','Event booking','Group reservation'],
    'hospital': ['Doctor consultation','Diagnostic tests','Follow-up appointments','Online consultation'],
    'hotel': ['Room booking','Suite reservation','Group stay'],
    'education': ['Class booking','Trial lesson','Campus visit'],
    'salon': ['Haircut','Styling session','Consultation'],
    'portfolio': ['Photo shoot','Consultation','Studio visit'],
}
FILTERS = {
    'fashion':['Size','Colour','Price','Fabric'], 'restaurant':['Dish','Price','Dietary preference'],
    'hospital':['Specialty','Doctor name','Availability'], 'hotel':['Dates','Guest count','Price','Amenities'],
    'education':['Subject','Level','Schedule'], 'portfolio':['Project type','Year','Client'],
}
PEOPLE = {'hospital':'patients','hotel':'guests','restaurant':'guests','education':'students',
          'fashion':'shoppers','portfolio':'clients'}
STORE = r'\b(?:online (?:[\w-]+ ){0,2}(?:store|shop)|e[ -]?commerce|shopping cart|(?:sell|buy|order)(?: \w+){0,4} online)\b'
BROWSE = r"\b(?:catalogue only|catalog only|informational only|no (?:online )?(?:sales|purchas\w*|checkout|orders|shopping)|without (?:online )?(?:purchas\w*|checkout|sales)|(?:do not|don.t|not) sell online)\b"


def business(original, rows):
    answers = [r['quote'] for r in rows if r['status']=='Confirmed' and not r.get('parent')
               and r['source']!='original' and r['field'] in ('Objective','Other','Deliverables')]
    domain = ''
    for source in [*reversed(answers), original]:
        matches = [key for key, pattern in DOMAINS.items() if re.search(r'\b(?:'+pattern+r')\b', source, re.I)]
        if matches:
            domain = matches[0] if len(matches)==1 else ''
            break
    if re.search(r"\b(?:donation (?:business|website|platform)|website for (?:my |a )?donations?)\b",original,re.I):
        return "donation"
    return domain


def selling(original, rows):
    latest = [r['quote'] for r in rows if r['status']=='Confirmed' and r['field'] in ('Objective','Features','Deliverables')
              and not r.get('parent') and r['source']!='original']
    for text in [*reversed(latest), original]:
        if re.search(BROWSE,text,re.I):
            return False
        if re.search(STORE,text,re.I):
            return True
    return False


# Keep the main prompts short. Always allow a custom answer.
DISCOVERY = {
    "donation": (["Collect donations","Share campaigns"],["Donation form","Campaign updates"],["Campaigns","How to donate","Contact"],["Donors","Volunteers"]),
    "restaurant": (["Show the menu","Take reservations","Accept orders"],["Menu","Table reservations","Online ordering"],["Menu","Location","Opening hours"],["Diners","Takeaway customers"]),
    "bakery": (["Show baked goods","Take orders"],["Cake catalogue","Custom cake requests","Pickup orders"],["Products","Custom cakes","Visit us"],["Local customers","Event planners"]),
    "fashion": (["Show collections","Sell clothing"],["Product catalogue","Size guide","Wishlist"],["Collections","Size guide","Contact"],["Shoppers","Wholesale buyers"]),
    "hotel": (["Show rooms","Take reservations"],["Room availability","Room booking","Guest enquiries"],["Rooms","Amenities","Location"],["Guests","Business travellers"]),
    "hospital": (["Help patients find care","Take appointments"],["Doctor directory","Appointment requests"],["Doctors","Departments","Contact"],["Patients","Caregivers"]),
    "education": (["Show courses","Accept applications"],["Course search","Application form"],["Courses","Admissions","Contact"],["Students","Parents"]),
    "portfolio": (["Showcase work","Find clients"],["Project gallery","Contact form"],["Work","About","Contact"],["Clients","Recruiters"]),
    "salon": (["Show services","Take appointments"],["Price list","Appointment booking"],["Services","Gallery","Location"],["New clients","Returning clients"]),
}


def contextual(key, domain, rows, prompt, options):
    people = PEOPLE.get(domain, 'customers')
    if key=='login-method' and domain=='restaurant':
        return 'Which sign-in methods should be available?', options
    if key=='booking-kind':
        if not domain:
            return 'What kind of business is this, and what should visitors book?', []
        return f'What would you like {people} to book?', BOOKINGS[domain]
    if key=='booking-confirmation':
        answer = next((r['quote'].split(': ',1)[-1] for r in rows if r.get('question')=='booking-kind'
                       and r['status']=='Confirmed'), '')
        if domain=='fashion' or 'tailor' in answer.lower():
            what = answer.lower() or 'appointments'
            return f'How should customers schedule their {what}?', [
                'Select an available time slot','Request a preferred date',
                'Contact the tailor directly' if 'tailor' in what else 'Contact the store directly',
                'Let the store assign a slot']
        if domain=='hospital':
            return 'How should patients schedule their visit?', ['Select an available slot','Request a call','Let reception assign a time']
        if domain=='hotel':
            return 'How should guests secure their stay?', ['Pay at check-in','Pay a deposit','Pay in full']
    if key=='search-filters':
        if domain=='fashion':
            return 'How should customers search or filter clothing products?', FILTERS[domain]
        return f'How should {people} narrow their search?', FILTERS.get(domain, [])
    if key=='dashboard' and domain:
        options = [f'{people.capitalize()} dashboard','Staff dashboard','Both']
    if key=='notices' and domain=='hospital':
        options = ['Appointment reminders','Schedule changes','Test results available']
    return prompt.replace('customers',people), options
