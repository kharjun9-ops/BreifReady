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
