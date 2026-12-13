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
    assert "₹50,000" in extracted and "Needed for approval" in extracted
    assert "Project checklist" in extracted and "How we calculated the estimate" in extracted
    assert "What you’ll receive" in extracted and "Tools and systems to use" in extracted
    assert "Technical constraints" not in extracted and "Acceptance criteria" not in extracted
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

