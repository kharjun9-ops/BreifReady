from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from backend import main
from backend.estimates import Assumptions, budget_amount


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path / "estimate.sqlite")
    with TestClient(main.app, headers={"X-BriefReady": "workspace"}) as api:
        yield api


def create(client, text):
    response = client.post("/api/draft", json={"original": text})
    assert response.status_code == 201
    return response.json()


def save(client, state, assumptions, items=(), expected=200):
    response = client.post("/api/estimate", json={"revision": state["revision"],
                            "assumptions": assumptions, "items": list(items)})
    assert response.status_code == expected, response.text
    return response.json()


def test_fictional_estimate_and_scope_recalculation(client):
    state = create(client, "Create a website.")
    baseline = state["estimate"]
    assert baseline["effort"] == {"low": 8, "high": 14}
    assert baseline["cost"] is baseline["duration"] is None
    item = baseline["items"][0]
    inputs = {"hourly_rate": "500", "hours_per_week": "20", "external_charges": "2000"}
    override = {"key": item["id"], "hours": {"low": 40, "high": 60}}
    saved = save(client, state, inputs, [override])
    estimate = saved["estimate"]
    assert estimate["effort"] == {"low": 40, "high": 60}
    assert estimate["cost"] == {"low": 22000, "high": 32000}
    assert estimate["duration"] == {"low": 2, "high": 3}
    assert client.get("/api/draft").json()["estimate"] == estimate
    assert save(client, saved, inputs, [override])["revision"] == saved["revision"]
    stale = save(client, state, inputs, [override], expected=409)
    assert "Reload" in stale["detail"]
    new_scope = client.patch("/api/draft", json={"revision": saved["revision"], "row_id": item["id"],
                             "field": item["field"], "text": "Build an itinerary engine."}).json()
    assert new_scope["estimate"]["items"][0]["override"] is None
    assert new_scope["estimate"]["cost"] is None
    assert new_scope["estimate"]["status"] == "unavailable"


def test_testing_setup_and_sequencing_are_counted_once(client):
    state = create(client, "Create a website. Require login.")
    by_field = {item["field"]: item["id"] for item in state["estimate"]["items"]}
    overrides = [{"key": by_field["Features"], "hours": {"low": 10, "high": 20}},
                 {"key": by_field["Deliverables"], "hours": {"low": 20, "high": 30}}]
    with pytest.raises(ValueError):
        Assumptions.model_validate({"shared_setup": {"low": 6, "high": 5}})
    assert budget_amount("Client budget ₹32,000.", "INR") == 32000
    assert budget_amount("Client budget 32,000.", "INR") is None
    assert budget_amount("Budget ₹15k.", "INR") is None
    saved = save(client, state, {"currency": "USD", "hourly_rate": 100, "hours_per_week": 20,
                 "shared_setup": {"low": 10, "high": 10}, "testing_percent": 25,
                 "external_charges": 50, "sequencing_weeks": 1}, overrides)
    assert saved["estimate"]["effort"] == {"low": 50, "high": 75}
    assert saved["estimate"]["cost"] == {"low": 5050, "high": 7550}
    assert saved["estimate"]["duration"] == {"low": 3.5, "high": 4.8}


def test_pdf_summary_appendix_and_owner_isolation(client):
    state = create(client, "Create a website. Our budget is ₹50,000.")
    text = " ".join(f"Requirement {i}: preserve the final appendix record." for i in range(165))
    response = client.patch("/api/draft", json={"revision": state["revision"], "field": "Other",
                                               "text": text + " FINAL-DETAIL-SENTINEL"})
    state = response.json()
    path = f"/api/brief.pdf?revision={state['revision']}"
    summary = client.get(path + "&appendix=false")
    assert summary.status_code == 200
    first = PdfReader(BytesIO(summary.content))
    assert len(first.pages) == 1
    assert "DRAFT" in first.pages[0].extract_text()
    full = client.get(path)
    assert full.headers["content-type"] == "application/pdf"
    doc = PdfReader(BytesIO(full.content))
    assert len(doc.pages) > 2
    extracted = "\n".join(page.extract_text() for page in doc.pages)
    assert "FINAL-DETAIL-SENTINEL" in extracted
    assert "₹50,000" in extracted and "Blocking decisions" in extracted
    assert "Deliverables checklist" in extracted and "Estimate assumptions and breakdown" in extracted
    with TestClient(main.app) as other:
        assert other.get(path).status_code == 404
    assert client.get("/api/brief.pdf?revision=1").status_code == 409


def test_editing_estimate_returns_approved_brief_to_draft(client):
    state = create(client, "Create a website. Require login.")
    for field in ("Objective","Features","Deliverables"):
        state = client.post("/api/scope", json={"revision": state["revision"], "kind": "finish-field",
                                               "key": "field-"+field}).json()
    criterion = state["criteria"][0]
    state = client.post("/api/review", json={"revision":state["revision"],"kind":"criterion",
                                            "text":criterion["text"],"key":criterion["row"]}).json()
    state = save(client, state, {"hourly_rate":500,"hours_per_week":20})
    approved = client.post("/api/review", json={"revision":state["revision"],"kind":"approve","reviewed":True}).json()
    assert approved["approval"]["current"]
    snapshot = approved["approval"]["latest"]["estimate"]
    pdf = client.get(f"/api/brief.pdf?revision={approved['revision']}&appendix=false")
    assert "APPROVED" in PdfReader(BytesIO(pdf.content)).pages[0].extract_text()
    new_state = save(client, approved, {"hourly_rate":600,"hours_per_week":20})
    assert not new_state["approval"]["current"]
    assert new_state["approval"]["latest"]["estimate"] == snapshot
    assert new_state["estimate"]["cost"] != snapshot["cost"]



def test_optional_feature_selection_recalculates_and_keeps_sample_out_of_handoff(client):
    state = create(client, "Create a website.")
    initial = state["estimate"]["preview"]
    assert initial["sample"] and initial["cost"] == {"low": 4000, "high": 7000}
    assert state["estimate"]["cost"] is None and "4,000" not in state["brief"]
    choice = dict(kind="add-feature", key="login", revision=state["revision"])
    updated = client.post("/api/scope", json=choice).json()
    preview = updated["estimate"]["preview"]
    assert preview["days"] == {"low": 2.8, "high": 5.2}
    assert "Customer login" in updated["checklist"]
    assert client.post("/api/scope", json=choice).status_code == 409
    choice["revision"] = updated["revision"]
    assert client.post("/api/scope", json=choice).status_code == 422
    selected = next(o for o in preview["options"] if o["key"] == "login")
    removed = client.post("/api/scope", json=dict(kind="remove", key=selected["selected"],
                                                revision=updated["revision"])).json()
    assert removed["estimate"]["preview"] == initial
    assert "Customer login" not in removed["checklist"]


def test_client_preview_uses_team_settings_and_respects_existing_decisions(client):
    state = create(client, "Create a website. Require login. No online payments.")
    saved = save(client, state, dict(hourly_rate=100, hours_per_week=20, shared_setup=dict(low=2,high=2),
                                     testing_percent=25, external_charges=100, sequencing_weeks=1))
    preview = saved["estimate"]["preview"]
    assert not preview["sample"] and preview["cost"] == saved["estimate"]["cost"]
    assert preview["days"] == {"low": 10, "high": 13.8}
    assert {o["key"] for o in preview["options"]} == {"chat", "booking"}
    assert client.post("/api/scope", json=dict(kind="add-feature", key="payments",
                                               revision=saved["revision"])).status_code == 422


def test_nonwebsite_does_not_offer_website_features(client):
    assert not create(client, "Create a printed report.")["estimate"]["preview"]["options"]


def set_budget(client, state, amount, currency="INR", expected=200):
    response = client.post("/api/budget", json=dict(revision=state["revision"], currency=currency, amount=amount))
    assert response.status_code == expected, response.text
    return response.json()


def test_automatic_budget_uses_priced_scope_and_never_sets_client_limit_implicitly(client):
    state = create(client, "Create a website. Require login.")
    preview = state["estimate"]["preview"]
    assert preview["budget"]["suggested"] == 13000
    assert preview["budget"]["amount"] is None
    assert "Budget: To be confirmed" in state["brief"]
    saved = set_budget(client, state, "13000")
    assert saved["score"] == state["score"] + 10
    assert saved["estimate"]["cost"] is None
    assert saved["estimate"]["preview"]["cost"] == preview["cost"]
    assert "Budget: ₹13,000" in saved["brief"]
    assert not any(q["field"] == "Budget" for q in saved["interview"])
    assert set_budget(client, saved, "13000.00")["revision"] == saved["revision"]
    set_budget(client, state, "10000", expected=409)
    changed = set_budget(client, saved, "6500.25")
    assert changed["estimate"]["preview"]["budget"]["fit"] == "below"
    assert changed["estimate"]["client"]["budget"] == ["₹6,500.25"]
    assert changed["estimate"]["preview"]["cost"] == preview["cost"]
    assert changed["score"] == saved["score"]
    assert client.get("/api/draft").json()["estimate"] == changed["estimate"]
    assert {s["text"] for s in changed["sources"]} >= {"₹13,000", "₹6,500.25"}
    row = next(r for r in changed["rows"] if r["field"] == "Budget")
    assert changed["evidence"][row["id"]]["state"] == "linked"
    team = save(client, changed, dict(hourly_rate=1000, hours_per_week=20, external_charges=100))
    assert team["estimate"]["preview"]["budget"]["suggested"] == 26100
    assert team["estimate"]["client"]["budget"] == ["₹6,500.25"]


def test_budget_prices_combined_interview_picks_but_not_ambiguous_free_text(client):
    state = create(client, "Create a website.")
    state = client.post("/api/scope", json=dict(revision=state["revision"], kind="answer", key="field-Features",
                                                choices=["Contact form", "Search", "Booking"])).json()
    assert state["estimate"]["preview"]["cost"] == {"low": 13000, "high": 25000}
    assert state["estimate"]["preview"]["budget"]["suggested"] == 25000
    row = next(r for r in state["rows"] if r["field"] == "Features")
    edited = client.patch("/api/draft", json=dict(revision=state["revision"], field="Features",
                                                  row_id=row["id"], text="Search in the booking form.")).json()
    assert edited["estimate"]["preview"]["budget"]["suggested"] is None


def test_confirm_partial_budget_after_interview_keeps_terms_and_reopens_approval(client):
    original = "Create a website. Require login. Our budget is ₹50,000."
    state = create(client, original)
    for field, text in (("Audience", "New customers"), ("Design", "Minimalist"),
                        ("Deadline", "Within a month"), ("Content ownership", "Client supplies content"),
                        ("Technical constraints", "Use existing hosting"), ("Acceptance criteria", "Client walkthrough")):
        state = client.patch("/api/draft", json=dict(revision=state["revision"], field=field,
                                                     text=text, complete=field == "Design")).json()
    for field in ("Objective", "Features", "Deliverables"):
        state = client.post("/api/scope", json=dict(revision=state["revision"], kind="finish-field",
                                                    key="field-"+field)).json()
    criterion = state["criteria"][0]
    state = client.post("/api/review", json=dict(revision=state["revision"], kind="criterion",
                                                 text=criterion["text"], key=criterion["row"])).json()
    state = client.post("/api/scope", json=dict(revision=state["revision"], kind="answer",
                                                key="field-Budget", choices=["Fixed cap"])).json()
    assert state["estimate"]["preview"]["budget"]["amount"] == "50000"
    approved = client.post("/api/review", json=dict(revision=state["revision"], kind="approve", reviewed=True)).json()
    assert approved["approval"]["current"]
    assert approved["score"] == 75
    saved = set_budget(client, approved, 50000)
    assert saved["original"] == original and saved["score"] == 80
    assert saved["rows"] == approved["rows"]
    assert not saved["approval"]["current"]
    assert saved["approval"]["latest"] == approved["approval"]["latest"]
    assert next(f for f in saved["fields"] if f["name"] == "Budget")["status"] == "Complete"
    updated = set_budget(client, saved, 12000)
    assert set(updated["estimate"]["client"]["budget"]) == {"₹12,000", "Fixed cap"}
    assert updated["estimate"]["preview"]["budget"]["fit"] == "within"
    assert "₹50,000" not in updated["brief"]


def test_incomplete_costs_and_ambiguous_or_foreign_budgets_are_never_guessed(client):
    state = create(client, "Create a website. Customers must be able to plan a custom route. Our budget is USD 500.")
    plan = state["estimate"]["preview"]["budget"]
    assert plan["currency"] == "USD" and plan["amount"] == "500"
    assert plan["fit"] is None and plan["suggested"] is None
    set_budget(client, state, 1000, expected=422)
    state = set_budget(client, state, 1000, currency="USD")
    assert state["estimate"]["client"]["budget"] == ["USD 1,000"]
    team = save(client, state, dict(currency="USD", hourly_rate=50, hours_per_week=20))
    assert team["estimate"]["preview"]["budget"]["suggested"] is None
    doubled = client.patch("/api/draft", json=dict(revision=team["revision"], field="Budget", text="USD 700")).json()
    plan = doubled["estimate"]["preview"]["budget"]
    assert plan["amount"] is None and plan["previous"] == ["USD 1,000", "USD 700"]
    assert set_budget(client, doubled, "850", currency="USD")["estimate"]["client"]["budget"] == ["USD 850"]


def test_budget_validation_and_ownership(client):
    state = create(client, "Create a website.")
    for amount in ("0", "-10", "0.001", "NaN", "1000000001", "perhaps"):
        set_budget(client, state, amount, expected=422)
    with TestClient(main.app, headers={"X-BriefReady": "workspace"}) as other:
        set_budget(other, state, 1000, expected=404)
    assert client.get("/api/draft").json()["revision"] == state["revision"]
