import pytest
from fastapi.testclient import TestClient
from backend import main


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path/"scope.sqlite")
    with TestClient(main.app, headers={"X-BriefReady":"workspace"}) as api:
        yield api


def action(client, state, kind, key, **data):
    res = client.post("/api/scope", json=dict(revision=state["revision"],kind=kind,key=key,**data))
    assert res.status_code == 200, res.text
    return res.json()


def test_payment_branch_and_removal(client):
    state = client.post("/api/draft",json={"original":"Accept online payments."}).json()
    payment = state["rows"][0]
    assert state["interview"][0]["id"] == "payment-methods"
    state = action(client,state,"answer","payment-methods",choices=["UPI","Cards"])
    assert "UPI" in state["brief"]
    assert all(q["id"]!="payment-methods" for q in state["interview"])
    state = action(client,state,"remove",payment["id"])
    assert "UPI" not in state["brief"]
    assert all(q["id"]!="payment-methods" for q in state["interview"])


def test_defer_revisit_and_decline(client):
    state = client.post("/api/draft",json={"original":"Maybe payments?"}).json()
    state = action(client,state,"defer","payment-required",text="Not sure")
    assert state["interview"][0]["deferred"]=="Not sure"
    state = action(client,state,"revisit","payment-required")
    state = action(client,state,"answer","payment-required",choices=["No"])
    assert all(q["id"] not in ("payment-methods","payment-required") for q in state["interview"])
    assert state["checklist"]=="To be confirmed"


@pytest.mark.parametrize("kind",["accept","reject"])
def test_suggestion_requires_decision(client,kind):
    state = client.post("/api/draft",json={"original":"Require customer login."}).json()
    suggestion=state["suggestions"][0]
    assert suggestion["text"] not in state["brief"]
    state=action(client,state,kind,suggestion["id"])
    assert not state["suggestions"]
    assert (suggestion["text"] in state["checklist"]) == (kind=="accept")
    row=next(r for r in state["rows"] if r["quote"]==suggestion["text"])
    assert any(s["id"]==row["source"] for s in state["sources"])
    state=action(client,state,"priority",row["id"],text="Won't have")
    assert suggestion["text"] not in state["checklist"]


def test_notes_independent_and_revision_checked(client):
    state=client.post("/api/draft",json={"original":"Build a website."}).json()
    assert client.put("/api/note",json=dict(version=0,text="internal")).status_code==200
    assert client.put("/api/note",json=dict(version=0,text="stale")).status_code==409
    assert client.get("/api/draft").json()==state
    assert client.get("/api/note").json()["text"]=="internal"
    with TestClient(main.app) as other:
        assert other.get("/api/note").status_code==404


def test_complete_existing_scope_and_uncertain_text(client):
    state=client.post("/api/draft",json={"original":"Require customer login."}).json()
    count=len(state["rows"])
    state=action(client,state,"finish-field","field-Features")
    assert len(state["rows"])==count
    assert all(q["id"]!="field-Features" for q in state["interview"])
    state=action(client,state,"answer","field-Budget",text="Not sure")
    assert "Budget: To be confirmed" in state["brief"]
    assert next(q for q in state["interview"] if q["id"]=="field-Budget")["deferred"]
