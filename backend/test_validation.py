import pytest
from fastapi.testclient import TestClient

from backend import main
from backend.domain import report
from backend.validation import check_evidence


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path / "review.sqlite")
    with TestClient(main.app, headers={"X-BriefReady": "workspace"}) as api:
        yield api


def create(client, original):
    response = client.post("/api/draft", json={"original": original})
    assert response.status_code == 201
    return response.json()


def mutation(client, state, route, payload, method="POST", expected=200):
    response = client.request(method, "/api/" + route, json={"revision": state["revision"], **payload})
    assert response.status_code == expected, response.text
    return response.json()


def test_context_and_source_integrity():
    original = "🌿 Do not add login. Build a website."
    start = original.index("login")
    old = dict(id="login", field="Features", status="Confirmed", source="original",
               quote="login", start=start, end=start + len("login"))
    state = dict(original=original, revision=1, reviewed=["Features"], rows=[
        old, dict(old, id="bad-source", source="missing"), dict(old, id="bad-offset", start=start - 1)
    ])
    evidence = check_evidence(state)
    assert evidence["login"]["state"] == "review"
    assert "Do not add login" in evidence["login"]["context"]
    assert evidence["bad-source"]["state"] == evidence["bad-offset"]["state"] == "invalid"
    result = report(state)
    assert result["checklist"] == "To be confirmed"
    assert all(item["status"] == "Unclear" for item in result["rows"])
    assert not result["approval"]["eligible"]


def test_reference_and_ambiguous_language_do_not_enter_confirmed_scope(client):
    for phrase in ("Competitors offer login.", "Login is optional.", "The existing app has login."):
        draft = create(client, phrase)
        assert "login" not in draft["checklist"]
        assert any(item["state"] == "review" for item in draft["evidence"].values())
        assert client.delete("/api/draft").status_code == 204


def test_conflict_needs_scope_change_and_records_resolution(client):
    state = create(client, "Registration is mandatory. Allow guest checkout.")
    conflict = next(i for i in state["validation"] if i["id"] == "guest-vs-registration")
    assert conflict["critical"] and len(conflict["rows"]) == 2
    row = next(r for r in state["rows"] if "mandatory" in r["quote"])
    state = mutation(client, state, "scope", dict(kind="priority", key=row["id"], text="Won't have"))
    assert all(i["id"] != conflict["id"] for i in state["validation"])
    resolution = state["conflict_resolutions"][0]
    source = next(s for s in state["sources"] if s["id"] == resolution["source"])
    assert "Registration is mandatory" in source["text"]
    assert "Registration is mandatory" not in state["checklist"]


def test_guest_checkout_without_registration_is_not_a_conflict(client):
    state = create(client, "Guest checkout without registration is required.")
    assert not any(i["category"] == "Conflict" for i in state["validation"])


def test_payment_dependencies_reopen_when_scope_changes(client):
    state = create(client, "Accept online payments with UPI.")
    dependency_ids = {"payment-provider", "payment-flow", "payment-security"}
    assert {i["id"] for i in state["validation"] if i["category"] == "Dependency"} == dependency_ids
    for key, text in [("payment-provider", "Use the client's existing provider."),
                      ("payment-flow", "Take payment at checkout and show the result."),
                      ("payment-security", "Use the provider's hosted payment form.")]:
        state = mutation(client, state, "review", dict(kind="dependency", key=key, text=text))
    assert all(i["resolved"] for i in state["validation"] if i["id"] in dependency_ids)
    row = next(r for r in state["rows"] if r["field"] == "Features")
    state = mutation(client, state, "draft", dict(field="Features",row_id=row["id"],
                     text="Accept credit card payments."), method="PATCH")
    assert all(not i["resolved"] for i in state["validation"] if i["id"] in dependency_ids)
    state = mutation(client, state, "scope", dict(kind="remove", key=row["id"]))
    assert not any(i["category"] == "Dependency" for i in state["validation"])


def test_approval_snapshot_and_stale_revision(client):
    state = create(client, "Create a website. Require customer login.")
    approve = dict(kind="approve", reviewed=True)
    mutation(client, state, "review", approve, expected=422)
    for field in ("Objective", "Features", "Deliverables"):
        state = mutation(client, state, "scope", dict(kind="finish-field", key="field-" + field))
    criterion = state["criteria"][0]
    assert "right account details" in criterion["text"]
    assert criterion["text"] not in state["brief"]
    mutation(client, state, "review", approve, expected=422)
    state = mutation(client, state, "review", dict(kind="criterion", key=criterion["row"], text=criterion["text"]))
    mutation(client, state, "review", dict(kind="approve", reviewed=False), expected=422)
    approved = mutation(client, state, "review", approve)
    snapshot = approved["approval"]["latest"]
    assert approved["approval"]["current"] and snapshot["approved_at"]
    assert snapshot["revision"] == state["revision"] and snapshot["brief"] == state["brief"]
    assert mutation(client, approved, "review", approve)["approval"]["latest"] == snapshot
    assert client.put("/api/note", json={"version": 0, "text": "Private"}).status_code == 200
    assert client.get("/api/draft").json()["approval"]["current"]
    changed = mutation(client, approved, "draft", dict(field="Features", row_id=criterion["row"],
                       text="Require staff login.", complete=True), method="PATCH")
    assert not changed["approval"]["current"] and changed["approval"]["latest"] == snapshot
    assert changed["criteria"][0]["state"] == "Review needed"
    assert criterion["text"] not in changed["brief"]
    mutation(client, approved, "review", approve, expected=409)
    mutation(client, changed, "review", approve, expected=422)

