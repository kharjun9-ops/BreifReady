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
