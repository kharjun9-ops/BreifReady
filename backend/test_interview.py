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


@pytest.mark.parametrize("prompt,expected,absent", [
    ("Build an online clothing store. No shipping. Maybe an admin panel?",
     {"returns-policy", "stock-tracking"}, {"shipping-rules", "admin-panel"}),
    ("Create a salon booking website with an availability calendar and SMS reminders.",
     {"reschedule", "cancellation"}, {"availability", "reminders"}),
    ("Build a portfolio with a gallery. No contact form.",
     {"case-studies"}, {"gallery", "contact-form"}),
    ("Create a website for my design business. Include services.",
     {"contact-form", "testimonials"}, {"services"}),
    ("I need a photography portfolio with appointment booking.",
     {"gallery", "availability", "contact-form"}, {"shipping-rules"}),
])
def test_finder_checks_project_specific_gaps(client, prompt, expected, absent):
    state = client.post("/api/draft", json={"original":prompt}).json()
    ideas = {s["id"] for s in state["suggestions"]}
    assert expected <= ideas and not ideas & absent
    assert len(ideas) == len(state["suggestions"])
    assert all(s["text"] not in state["checklist"] for s in state["suggestions"])


def test_finder_decisions_are_sourced_and_survive_reload(client):
    state = client.post("/api/draft", json={"original":"Build an e-commerce website."}).json()
    original = {s["id"]: s for s in state["suggestions"]}
    state = action(client, state, "defer-suggestion", "shipping-rules")
    assert not state["sources"] and "Shipping rules" not in state["brief"]
    state = action(client, state, "reject", "admin-panel")
    state = action(client, state, "accept", "returns-policy", text="Fake order tracking")
    assert "Fake order tracking" not in str(state)
    saved = client.get("/api/draft").json()
    assert {s["id"]:s["deferred"] for s in saved["suggestions"]} == {
        "shipping-rules":True, "stock-tracking":False}
    assert "Excluded: Admin panel" in saved["brief"] and "Admin panel" not in saved["checklist"]
    assert "Returns policy page" in saved["brief"] and "Returns policy page" in saved["checklist"]
    assert "Shipping rules" not in saved["checklist"]
    assert {i["text"] for i in saved["estimate"]["items"]} == {"website", "Returns policy page"}
    row = next(r for r in saved["rows"] if r.get("suggestion") == "returns-policy")
    assert saved["evidence"][row["id"]]["state"] == "linked"
    source = next(s for s in saved["sources"] if s["id"] == row["source"])
    assert source["prompt"] == original["returns-policy"]["question"]
    state = action(client, saved, "revisit-suggestion", "shipping-rules")
    assert not any(s["deferred"] for s in state["suggestions"])
    state = action(client, state, "accept", "shipping-rules")
    assert any(c["requirement"].startswith("Shipping rules") for c in state["criteria"])
    assert "Acceptance criteria review" in state["blockers"]


def test_finder_handles_unknown_type_and_rechecks_scope_on_write(client):
    state = client.post("/api/draft", json={"original":"Build a website. No online store."}).json()
    assert not state["suggestions"]
    for kind, key in [("finder-type","invalid"), ("accept","returns-policy"), ("defer-suggestion","fake")]:
        assert client.post("/api/scope", json=dict(kind=kind, key=key, revision=1)).status_code == 422
    state = action(client, state, "finder-type", "portfolio")
    assert state["finder"]["selected"] == "portfolio"
    assert any(s["id"] == "gallery" for s in state["suggestions"])
    stale = dict(kind="accept", key="gallery", revision=state["revision"])
    state = action(client, state, "answer", "field-Features", choices=["Contact form"])
    assert all(s["id"] != "contact-form" for s in state["suggestions"])
    assert client.post("/api/scope", json=stale).status_code == 409
    state = action(client, state, "finder-type", "auto")
    assert client.post("/api/scope", json={**stale, "revision":state["revision"]}).status_code == 422
    state = action(client, state, "answer", "field-Deliverables", text="Appointment booking portal")
    assert "booking" in state["finder"]["detected"]
    assert any(s["id"] == "reminders" for s in state["suggestions"])


def test_rejecting_a_suggestion_removes_the_interview_choice(client):
    state = client.post("/api/draft", json={"original":"Create a portfolio website."}).json()
    state = action(client, state, "reject", "contact-form")
    assert "Contact form" not in next(q["options"] for q in state["interview"] if q["field"] == "Features")
    assert "Contact form" not in state["checklist"]
    assert all(s["id"] != "contact-form" for s in state["suggestions"])


def test_finder_preferences_preserve_approval_but_accepting_changes_scope(client):
    state = client.post("/api/draft", json={"original":"Create a portfolio website. Require login."}).json()
    for field in ["Features", "Objective", "Deliverables"]:
        state = action(client, state, "finish-field", "field-" + field)
    criterion = state["criteria"][0]
    state = client.post("/api/review", json=dict(kind="criterion", key=criterion["row"],
                        text=criterion["text"], revision=state["revision"])).json()
    approved = client.post("/api/review", json=dict(kind="approve", reviewed=True,
                           revision=state["revision"])).json()
    state = action(client, approved, "defer-suggestion", "gallery", finder_version=0)
    assert state["approval"]["current"] and state["revision"] == approved["revision"]
    assert state["brief"] == approved["brief"]
    stale = dict(kind="reject", key="gallery", finder_version=0, revision=state["revision"])
    assert client.post("/api/scope", json=stale).status_code == 409
    state = action(client, state, "accept", "gallery", finder_version=state["finder"]["version"])
    assert not state["approval"]["current"]
    assert "Project gallery" in state["checklist"]
    assert "Project gallery" not in state["approval"]["latest"]["checklist"]
