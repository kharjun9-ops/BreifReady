import pytest
from backend.test_interview import action
from backend import main
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path/"context.sqlite")
    with TestClient(main.app, headers={"X-BriefReady":"workspace"}, client=("context-tests", 50000)) as api:
        yield api


def start(client, request):
    state = client.post('/api/draft', json={'original': request}).json()
    assert all(len(q['options']) <= 4 for q in state['interview'])
    return state, {q['id']: q for q in state['interview']}


@pytest.mark.parametrize('request_text,choice', [
    ('clothing website with booking', 'Tailoring appointments'),
    ('restaurant website with reservations', 'Table reservation'),
    ('hospital website with appointments', 'Doctor consultation'),
    ('hotel website with booking', 'Room booking'),
    ('business website with booking', None),
])
def test_booking(client, request_text, choice):
    state, questions = start(client, 'Create a ' + request_text + '.')
    options = questions['booking-kind']['options']
    if not choice:
        assert not options
        return
    assert choice in options
    state = action(client, state, 'answer', 'booking-kind', choices=[choice])
    follow = next(q for q in state['interview'] if q['id']=='booking-confirmation')
    if 'Tailoring' in choice:
        assert 'Contact the tailor directly' in follow['options']


@pytest.mark.parametrize('project', ['clothing catalogue without online purchasing', 'portfolio website',
                                     'hotel website with room booking'])
def test_no_unrelated_questions(client, project):
    _, questions = start(client, 'Create a ' + project + '.')
    assert not {'checkout', 'orders', 'booking-kind'} & questions.keys()


def test_optional_ideas(client):
    state, questions = start(client, 'Create an online clothing store with search.')
    assert {'checkout','orders','delivery','catalogue','search-filters'} <= questions.keys()
    idea = state['suggestions'][0]['id']
    updated = action(client, state, 'dismiss', idea)
    assert idea not in {s['id'] for s in updated['suggestions']}
    for field in ('score','estimate','checklist','blockers'):
        assert state[field] == updated[field]


def test_business_alone_does_not_resolve_booking(client):
    state, _ = start(client, 'Create a business website with booking.')
    state = action(client, state, 'answer', 'booking-kind', text='A restaurant')
    question = next(q for q in state['interview'] if q['id']=='booking-kind')
    assert 'Table reservation' in question['options']
    assert 'Booking type' in state['blockers']
    business_id = state['conversation'][-1]['id']
    state = action(client, state, 'answer', 'booking-kind', choices=['Table reservation'])
    state = action(client, state, 'answer', 'booking-confirmation', choices=['Staff approval'])
    state = action(client, state, 'edit-answer', business_id, text='Hospital')
    assert 'Staff approval' not in state['brief']
    assert 'Table reservation' not in state['brief']
    question = next(q for q in state['interview'] if q['id']=='booking-kind')
    assert 'Doctor consultation' in question['options']


@pytest.mark.parametrize("mode", ["text", "voice"])
def test_food_theme_and_noisy_intake(client, mode):
    original = ("I want a website from my restaurant it should be a burger restaurant "
                "that I am making I want you to make a website and add login credential "
                "and i want theme to be foodie related")
    state = client.post('/api/draft', json=dict(original=original, input_mode=mode)).json()
    assert state['original'] == original
    assert state['cleaned'] == 'I want a website for my burger restaurant with login and a food-inspired theme'
    assert {r['quote'] for r in state['rows'] if r['status']=='Confirmed'} == {'burger restaurant','login','website'}
    assert any(r['field']=='Design' and r['status']=='Unclear' for r in state['rows'])
    assert any(q['id']=='login-audience' for q in state['interview'])
    assert {'dining-menu','diet','specials'} <= {s['id'] for s in state['suggestions']}
    assert 'foodie related' not in state['checklist']


def test_cleanup_retains_qualifications(client):
    original = 'I want a website. I want a website. No delivery. Budget ₹24,000. Launch by May 2.'
    state, _ = start(client, original)
    assert state['cleaned'] == original.replace('I want a website. ', '', 1)
    assert state['original']==original


def test_more_specific_repeat_keeps_details(client):
    state, _ = start(client, 'I need a website. I need a website for my bakery with a gallery. '
                     'Budget ₹25,000. No online payments. I need a website.')
    assert state['cleaned'] == ('I need a website for my bakery with a gallery. '
                                'Budget ₹25,000. No online payments.')
    assert not any(r['quote'].lower() == 'i need a website' for r in state['rows'])
    assert any(r['quote'] == 'gallery' for r in state['rows'])


def test_corrected_intake_and_revision(client):
    raw = ('I need a website for my resturant business. So build my restauraant website. '
           'Customers must be able to log in. The design should be classy. Our budget is ₹50,000.')
    state, _ = start(client, raw)
    assert state['cleaned'] == ('I need a website for my restaurant business. Customers must be able '
                                'to log in. The design should be classy. Our budget is ₹50,000.')
    assert state['directions']['names'][0] == 'Luxury Fine Dining'
    assert sum('website' in r['quote'] for r in state['rows']) == 1
    assert all(e['state']!='invalid' for e in state['evidence'].values())
    data = dict(revision=state['revision'], text='Create a modern hotel website with booking. Budget ₹40,000.')
    updated = client.patch('/api/request', json=data).json()
    assert updated['original']==raw and updated['directions']['collection']=='hotel'
    assert '₹40,000' in updated['brief'] and '₹50,000' not in updated['brief']
    assert any('Room booking' in q['options'] for q in updated['interview'])
    assert client.patch('/api/request', json=data).status_code==409


def test_shorthand_and_ambiguity(client):
    state, questions = start(client, 'pls build a resto website with cust login and appt ASAP. Add POS. No card payments.')
    assert state['cleaned'].startswith('Please build a restaurant website with customer login and appointment as soon as possible.')
    assert any('“POS”' in q['prompt'] for q in questions.values())
    assert 'No card payments.' in state['cleaned']
    assert 'POS' not in state['checklist']


def test_login_paraphrases_keep_roles_and_constraints():
    from backend.cleanup import normalize
    text = ('Customers must be able to log in. Add customer login. Include staff login. '
            'No guest login. Staff must sign in with SSO. Budget ₹30,000. Due by June 5.')
    assert normalize(text) == text.replace('Add customer login. ', '')
    assert normalize('No delivery\nAdd a menu') == 'No delivery\nAdd a menu'


def test_consolidate_and_notes(client):
    original = 'Jewellery. Build a website. Build a website on jewellery. Budget ₹50,000.'
    state, _ = start(client,original)
    assert state['original']==original
    assert state['cleaned']=='Build a website for a jewellery business. Budget ₹50,000.'
    assert len(state['rows'])==2
    state=action(client,state,'note','Design',text='Add ring sizing')
    state=client.get('/api/draft').json()
    assert 'Design — Add ring sizing' in state['brief']
    state=action(client,state,'propose-note','Design',text='Add ring sizing')
    assert state['rows'][-1]['status']=='Unclear'
    assert 'ring sizing' not in state['checklist']
    state=action(client,state,'note','Design',text='Use gold accents')
    assert state['developer_notes']=={'Design':'Use gold accents'}


def test_review_switch(client):
    state,_=start(client,'Create a website. Require login.')
    login=next(r for r in state['rows'] if r['field']=='Features')
    size=len(state['estimate']['items'])
    state=action(client,state,'include',login['id'])
    assert 'login' not in state['checklist']
    assert len(state['estimate']['items'])<size
    state=action(client,state,'include',login['id'])
    assert 'login' in state['checklist']
    assert len(state['estimate']['items'])==size
    assert [e['included'] for e in state['decision_log']]==[False,True]


def test_semantic_scope():
    from backend.cleanup import unique_rows
    rows=[dict(id=str(i),quote=q,field='Features',status='Confirmed')
          for i,q in enumerate(['Customers can sign in','Customer login','Staff login','Wishlist','Add a wish list'])]
    assert [r['id'] for r in unique_rows(rows)]==['0','2','3']


def test_donation_flow_and_review(client):
    text=('I need a website for my donation business. build a donation asap.Customers must be able '
          'to log in n upload image. The design should be simple n professional. Our budget is ₹50,000.')
    state, questions=start(client,text)
    assert state['original']==text
    assert state['cleaned']==('I need a website for my donation business as soon as possible. Customers must be able '
                              'to log in and upload images. The design should be simple and professional. Our budget is ₹50,000.')
    assert len([r for r in state['rows'] if r['status']=='Confirmed'])==5
    assert list(questions)[0]=='donation-kind'
    assert len(questions)<=5
    assert len(state['suggestions'])==3
    state=action(client,state,'answer','donation-kind',choices=['Physical items'])
    ids={q['id'] for q in state['interview']}
    assert 'donation-items' in ids and 'donation-money' not in ids
    assert len(state['criteria'])==2 and all(c['text'] for c in state['criteria'])
    payload=dict(kind='criteria',revision=state['revision'],reviewed=False)
    assert client.post('/api/review',json=payload).status_code==422
    payload['reviewed']=True
    saved=client.post('/api/review',json=payload).json()
    assert all(c['state']=='Reviewed' for c in saved['criteria'])
    assert client.post('/api/review',json=payload).status_code==409


def test_combined_and_calendar_results():
    from backend.validation import proposed_criterion
    result=proposed_criterion({'quote':'Contact form, Booking'})
    assert 'enquiry' in result and 'request a time' in result
    assert 'unavailable slots' in proposed_criterion({'quote':'Availability calendar'})


def test_ambiguous_letter_and_specific_options(client):
    state, questions=start(client,'Create a hospital website. Use variable n for capacity.')
    assert 'variable n' in state['cleaned']
    assert any('“n”' in q['prompt'] for q in questions.values())
    assert 'patients' in questions['field-Features']['prompt']
    assert 'Appointment requests' in questions['field-Features']['options']
    assert 'Sell products' not in questions['field-Objective']['options']


@pytest.mark.parametrize('duplicate',['build cloth web asap','create clothng webiste ASAP','make apparel site asap'])
def test_repeated_site_and_constraints(client,duplicate):
    raw=('I need a website for my clothing business.'+duplicate+
         ' n Customers must be able to log in. The design should be modern. Our budget is ₹50,000.'
         ' No online payments. Must use existing hosting.')
    state,_=start(client,raw)
    assert state['original']==raw
    assert state['cleaned']==('I need a website for my clothing business as soon as possible. '
        'Customers must be able to log in. The design should be modern. Our budget is ₹50,000. '
        'No online payments. Must use existing hosting.')
    assert any(r['field']=='Deadline' and r['status']=='Unclear' for r in state['rows'])
    assert len([r for r in state['rows'] if r['field']=='Deliverables'])==1
    assert len(state['estimate']['items'])==2
    assert state['brief'].count('clothing business')==1


def test_five_features_and_pdf(client):
    from io import BytesIO
    from pypdf import PdfReader
    state,_=start(client,'Build a website. Customer login. Product filters. Wishlist. Stock alerts. '
                  'Save custom measurements. Add a wish list. Budget ₹50,000.')
    assert len(state['criteria'])==5
    assert len(state['estimate']['items'])==6
    assert len({c['text'] for c in state['criteria'] if c['text']})==5
    key=state['criteria'][-1]['row']
    manual='The saved waist value remains 81 cm after reload.'
    state=client.post('/api/review',json=dict(revision=state['revision'],kind='criterion',key=key,text=manual)).json()
    state=action(client,state,'note','Review',text='Please check these examples.')
    state=client.post('/api/review',json=dict(revision=state['revision'],kind='criteria',reviewed=True)).json()
    assert manual in state['brief']
    pdf=client.get('/api/brief.pdf',params={'revision':state['revision']})
    assert manual in ' '.join(' '.join(p.extract_text() for p in PdfReader(BytesIO(pdf.content)).pages).split())
    state=action(client,state,'include',key)
    assert len(state['criteria'])==4 and manual not in state['brief']
    state=action(client,state,'include',key)
    assert manual in state['brief']
    state=client.patch('/api/draft',json=dict(revision=state['revision'],row_id=key,field='Features',text='Archive saved outfits')).json()
    assert manual not in state['brief'] and 'active list' in state['criteria'][-1]['text']


def test_criteria_from_interview_and_suggestions(client):
    state,_=start(client,'Create a website.')
    state=action(client,state,'answer','field-Features',choices=['Contact form','Booking'])
    assert [c['requirement'] for c in state['criteria']]==['Contact form','Booking']
    state=action(client,state,'answer','field-Deliverables',text='Compare saved outfits')
    assert 'side by side' in state['criteria'][-1]['text']


def test_accepted_suggestion_results(client):
    state,_=start(client,'Create an online store.')
    ideas=[v for v in state['suggestions'] if v['field']=='Features']
    state=action(client,state,'accept',ideas[0]['id'])
    state=action(client,state,'reject',ideas[1]['id'])
    assert [c['requirement'] for c in state['criteria']]==[ideas[0]['text']]
