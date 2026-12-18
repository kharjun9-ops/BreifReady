import json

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


def topic(state, name):
    return next(f["status"] for f in state["fields"] if f["name"] == name)


def test_saved_interview_answers_complete_on_load_without_rewriting_approval(client):
    original = "Create a website. Require login. Our budget is ₹50,000."
    state = client.post("/api/draft", json={"original": original}).json()
    for field in ("Features", "Deliverables", "Objective"):
        state = action(client, state, "finish-field", "field-" + field)
    state = action(client, state, "answer", "login-method", choices=["One-time code"])
    state = client.patch("/api/draft", json=dict(revision=state["revision"], field="Design",
                                                 text="Minimalist", complete=True)).json()
    state = client.post("/api/budget", json=dict(revision=state["revision"], amount=50000, currency="INR")).json()
    replies = {"Audience": "Returning customers", "Deadline": "Within a month",
               "Content ownership": "Client supplies content", "Technical constraints": "Use existing CMS",
               "Acceptance criteria": "Client walkthrough"}
    for field, choice in replies.items():
        state = action(client, state, "answer", "field-" + field, choices=[choice], complete=False)
    assert not state["interview"]
    assert topic(state, "Acceptance criteria") == "Partial" and state["score"] == 95
    assert not state["approval"]["eligible"]
    criterion = state["criteria"][0]
    state = client.post("/api/review", json=dict(kind="criterion", revision=state["revision"],
                                                 key=criterion["row"], text=criterion["text"])).json()
    assert state["score"] == 100 and not state["approval"]["current"]
    assert "Open decisions" not in state["brief"]
    state = client.post("/api/review", json=dict(kind="approve", revision=state["revision"], reviewed=True)).json()

    # Recreate an already approved draft from before automatic scoring. Include
    # an older reply that only has a linked question and no structured turn.
    with main.connection() as db:
        stored = json.loads(db.execute("SELECT data FROM drafts").fetchone()[0])
        assert set(stored["reviewed"]).isdisjoint(replies)
        answer = next(r for r in stored["rows"] if r["field"] == "Audience")
        next(s for s in stored["sources"] if s["id"] == answer["source"]).pop("turn")
        snapshot = stored["approval_log"][-1]
        snapshot["score"] = 80
        snapshot["brief"] += "\n\nOpen decisions (To be confirmed): " + ", ".join(replies)
        db.execute("UPDATE drafts SET data=?", (json.dumps(stored),))
    resumed = client.get("/api/draft").json()
    assert resumed["score"] == 100 and all(topic(resumed, name) == "Complete" for name in replies)
    assert resumed["revision"] == state["revision"] and resumed["approval"]["current"]
    assert resumed["approval"]["latest"] == snapshot
    assert not resumed["interview"] and not resumed["questions"]
    assert "Open decisions" not in resumed["brief"]
    with main.connection() as db:
        assert json.loads(db.execute("SELECT data FROM drafts").fetchone()[0]) == stored


def test_answered_topic_reopens_for_new_followups_and_closes_after_revisit(client):
    state = client.post("/api/draft", json={"original": "Build a website."}).json()
    state = action(client, state, "answer", "field-Technical constraints", choices=["Use existing hosting"])
    assert topic(state, "Technical constraints") == "Complete"
    state = action(client, state, "answer", "field-Features", choices=["Booking"])
    assert topic(state, "Technical constraints") == "Partial"
    state = action(client, state, "answer", "booking-kind", choices=["Class booking"])
    state = action(client, state, "defer", "booking-confirmation", text="Decide later")
    assert topic(state, "Technical constraints") == "Partial"
    assert not any(q["id"] in ("field-Technical constraints", "field-Features") for q in state["interview"])
    state = action(client, state, "revisit", "booking-confirmation")
    state = action(client, state, "answer", "booking-confirmation", choices=["Instant confirmation"])
    assert topic(state, "Technical constraints") == "Complete"
    assert topic(state, "Features") == "Complete"


def test_ambiguous_edited_or_removed_answers_do_not_keep_full_credit(client):
    state = client.post("/api/draft", json={"original": "Build a website."}).json()
    state = action(client, state, "answer", "field-Deadline", text="By 20 January 2027", input_mode="voice")
    assert topic(state, "Deadline") == "Complete"
    state = action(client, state, "edit-answer", state["conversation"][-1]["id"], text="Maybe soon")
    assert topic(state, "Deadline") == "Partial"
    assert "Maybe soon" not in state["brief"]
    question = next(q for q in state["interview"] if q["field"] == "Deadline")
    state = action(client, state, "answer", question["id"], choices=["Within two weeks"])
    assert topic(state, "Deadline") == "Complete"
    state = action(client, state, "remove", question["target"])
    assert topic(state, "Deadline") == "Missing"
    assert any(q["id"] == "field-Deadline" for q in state["interview"])


def test_clear_amount_and_budget_preferences_are_distinct(client):
    state = client.post("/api/draft", json={"original": "Build a website."}).json()
    state = action(client, state, "answer", "field-Budget", choices=["Request a cost estimate first"])
    assert topic(state, "Budget") == "Partial"
    state = action(client, state, "edit-answer", state["conversation"][-1]["id"], text="₹25,000")
    assert topic(state, "Budget") == "Complete"
    state = action(client, state, "edit-answer", state["conversation"][-1]["id"], text="Not sure")
    assert topic(state, "Budget") == "Missing"
    assert any(q["id"] == "field-Budget" and q["deferred"] for q in state["interview"])


def test_payment_dependencies_keep_feature_answer_partial_until_resolved(client):
    state = client.post("/api/draft", json={"original": "Create a website."}).json()
    state = action(client, state, "answer", "field-Features", choices=["Online payments"])
    state = action(client, state, "answer", "payment-methods", choices=["Cards"])
    assert topic(state, "Features") == "Partial"
    assert not any(q["id"] == "field-Features" for q in state["interview"])
    for key, text in (("payment-provider", "Use the client's existing provider."),
                      ("payment-flow", "Charge at checkout and allow retry on failure."),
                      ("payment-security", "Collect card details on the provider's hosted form.")):
        state = client.post("/api/review", json=dict(kind="dependency", key=key, text=text,
                                                     revision=state["revision"])).json()
    assert topic(state, "Features") == "Complete"
    assert topic(state, "Technical constraints") == "Partial"
    assert any(q["id"] == "field-Technical constraints" for q in state["interview"])
    assert not state["approval"]["eligible"]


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


def test_editing_a_payment_reply_retires_only_dependent_scope(client):
    state = client.post("/api/draft", json={"original":"Build a website. Maybe online payments?"}).json()
    state = action(client, state, "answer", "payment-required", choices=["Yes"])
    payment = state["conversation"][0]
    state = action(client, state, "answer", "payment-methods", choices=["UPI", "Cards"])
    methods = state["conversation"][-1]
    assert state["interview"][0]["id"] != "payment-methods"
    state = action(client, state, "answer", "field-Audience", text="Local customers")
    previous = state["revision"]
    state = action(client, state, "edit-answer", payment["id"], choices=["No"])
    assert state["original"].endswith("Maybe online payments?")
    assert "Local customers" in state["brief"] and "UPI" not in state["brief"]
    assert "Online payments" not in state["checklist"]
    assert all(q["id"] != "payment-methods" for q in state["interview"])
    assert all("Online payments" not in q["options"] for q in state["interview"])
    assert [t["status"] for t in state["conversation"]] == ["replaced", "past", "current", "current"]
    assert state["conversation"][1]["answer"] == "Payment methods: UPI, Cards"
    assert not any(i["id"].startswith("payment-") for i in state["validation"])
    for key, rev, code in [(payment["id"], previous, 409), (payment["id"], state["revision"], 422),
                           (methods["id"], state["revision"], 422), ("invented", state["revision"], 422)]:
        assert client.post("/api/scope", json=dict(kind="edit-answer",key=key,revision=rev,text="Fake")).status_code == code
    loaded = client.get("/api/draft").json()
    assert loaded["conversation"] == state["conversation"]
    state = action(client, loaded, "edit-answer", loaded["conversation"][-1]["id"], text="Yes")
    assert state["interview"][0]["id"] == "payment-methods"
    assert "UPI" not in state["brief"]
    assert "Won't have" not in state["brief"]
    assert sum("Online payments" in i["text"] for i in state["estimate"]["items"]) == 1


def test_booking_edit_reopens_confirmation_and_keeps_independent_payments(client):
    state = client.post("/api/draft", json={"original":"Build a website."}).json()
    state = action(client, state, "answer", "field-Features", choices=["Online payments", "Booking"])
    root = state["conversation"][0]
    state = action(client, state, "answer", "payment-methods", choices=["Net banking"])
    assert state["interview"][0]["id"] == "booking-kind"
    state = action(client, state, "answer", "booking-kind", choices=["Class booking"])
    booking = state["conversation"][-1]
    assert state["interview"][0]["id"] == "booking-confirmation"
    state = action(client, state, "answer", "booking-confirmation", choices=["Staff approval"])
    state = action(client, state, "edit-answer", booking["id"], choices=["Room booking"])
    assert state["interview"][0]["id"] == "booking-confirmation"
    assert "Staff approval" not in state["brief"] and "Class booking" not in state["brief"]
    assert "Room booking" in state["brief"] and "Net banking" in state["brief"]
    state = action(client, state, "defer", "booking-confirmation", text="Not sure")
    state = action(client, state, "edit-answer", root["id"], choices=["Online payments", "Customer login"])
    assert state["interview"][0]["id"] == "login-method"
    assert not any(q["id"].startswith("booking-") for q in state["interview"])
    assert "Room booking" not in state["brief"] and "Net banking" in state["brief"]
    assert "booking-confirmation" not in state["deferred"]


def test_edit_to_not_sure_restores_original_evidence_and_allows_revisit(client):
    state = client.post("/api/draft", json={"original":"Maybe online payments?"}).json()
    original = state["rows"][0]
    state = action(client, state, "answer", "payment-required", choices=["Yes"])
    state = action(client, state, "edit-answer", state["conversation"][0]["id"], text="Not sure")
    assert state["rows"] == [original]
    assert state["interview"][0]["deferred"] == "Not sure"
    assert "Online payments are required" not in state["brief"]
    assert "Not sure" not in state["checklist"]
    state = action(client, state, "revisit", "payment-required")
    assert not state["interview"][0]["deferred"]
    assert state["conversation"][-1]["status"] == "past"


def test_editing_voice_reply_invalidates_approval_and_preserves_evidence(client):
    state = client.post("/api/draft", json={"original":"Build a website."}).json()
    state = action(client, state, "answer", "field-Features", text="Contact form",
                   input_mode="voice", complete=True)
    turn = state["conversation"][0]
    assert turn["voice"]
    for field in ["Objective", "Deliverables"]:
        state = action(client, state, "finish-field", "field-"+field)
    row = state["criteria"][0]["row"]
    state = client.post("/api/review",json=dict(kind="criterion", key=row, text="Form submits successfully.",
                        revision=state["revision"])).json()
    state = client.post("/api/review",json=dict(kind="approve", reviewed=True,revision=state["revision"])).json()
    assert state["approval"]["current"]
    state = action(client, state, "edit-answer", turn["id"], text="Search", complete=True)
    assert not state["approval"]["current"]
    assert "Contact form" in state["approval"]["latest"]["checklist"]
    assert "Contact form" not in state["checklist"]
    assert state["evidence"][row]["context"] == "Search"
    assert state["criteria"][0]["state"] == "Review needed"
    assert state["conversation"][0]["answer"] == "Contact form"


def test_payment_method_change_reopens_approval_decisions(client):
    state = client.post("/api/draft", json={"original":"Customers must pay online."}).json()
    state = action(client, state, "answer", "payment-methods", choices=["UPI"])
    turn = state["conversation"][0]
    state = client.post("/api/review", json=dict(kind="dependency", key="payment-provider",
                        text="Use the existing UPI provider.", revision=state["revision"])).json()
    assert "existing UPI provider" in state["brief"]
    state = action(client, state, "edit-answer", turn["id"], choices=["Cards"])
    assert "UPI" not in state["brief"] and "Payment methods: Cards" in state["brief"]
    assert "Payment provider" in state["blockers"]


def test_uncertain_reply_is_deferred_and_missing_until_confirmed(client):
    state = client.post("/api/draft", json={"original":"Build a website."}).json()
    state = action(client, state, "answer", "field-Features", text="I'm not sure yet.")
    assert state["conversation"][0]["status"] == "deferred"
    assert state["conversation"][0]["answer"] == "I'm not sure yet."
    assert "Features: To be confirmed" in state["brief"]
    assert "not sure" not in state["brief"]
