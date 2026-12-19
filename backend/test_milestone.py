from fastapi.testclient import TestClient
from backend import main
from backend.domain import extract
from backend.domain import FIELDS, report


def test_no_applicable_fields():
    state = dict(rows=[], reviewed=[], not_applicable={f[0]:"Outside scope" for f in FIELDS})
    assert report(state)["score"] is None
    assert not report(state)["questions"]


def test_provider_failure_preserves_draft(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path / "draft.sqlite")
    monkeypatch.setattr(main.provider, "available", lambda: True)
    def offline(_):
        raise TimeoutError()
    monkeypatch.setattr(main.provider, "candidates", offline)
    client = TestClient(main.app)
    headers = {"X-BriefReady":"workspace"}
    client.post("/api/draft", json={"original":"Need a website."}, headers=headers)
    assert client.post("/api/assist?revision=1", headers=headers).status_code == 502
    assert client.get("/api/draft").json()["revision"] == 1


def test_mixed_evidence_and_offsets():
    original = "🌿 Build a modern website quickly."
    rows = extract(original)
    assert any(r["quote"] == "website" and r["status"] == "Confirmed" for r in rows)
    assert any(r["field"] == "Deadline" and r["status"] == "Unclear" for r in rows)
    assert all(original[r["start"]:r["end"]] == r["quote"] for r in rows)
    assert all(r["status"] == "Unclear" for r in extract("No login needed."))


def test_revision_ownership_and_handoff(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path / "test.sqlite")
    client = TestClient(main.app)
    headers = {"X-BriefReady": "workspace"}
    assert client.post("/api/draft", json={"original":"hello"}).status_code == 403
    first = client.post("/api/draft", json={"original":"Build a modern website quickly."}, headers=headers)
    assert first.status_code == 201
    assert "☐ website" in first.json()["checklist"]
    assert "modern" not in first.json()["brief"]
    assert TestClient(main.app).get("/api/draft").status_code == 404
    edit = dict(revision=1, field="Budget", text="₹50,000", complete=True)
    result = client.patch("/api/draft", json=edit, headers=headers).json()
    assert result["score"] > first.json()["score"]
    assert "Budget: ₹50,000" in result["brief"]
    assert client.patch("/api/draft", json=edit, headers=headers).status_code == 409
    assert client.get("/api/draft").json()["original"] == first.json()["original"]
    assert client.delete("/api/draft", headers=headers).status_code == 204
    assert client.get("/api/draft").status_code == 404


def test_website_fields_are_independent():
    original = "Create a five-page website for my bakery with online booking for ₹50,000."
    state = report(dict(original=original, rows=extract(original), reviewed=[], revision=1))
    assert {row["field"]: row["quote"] for row in state["rows"]} == {
        "Objective": "Create a five-page website for my bakery",
        "Deliverables": "five-page website", "Features": "online booking", "Budget": "₹50,000"}
    assert "Cake tasting" in state["interview"][0]["options"]
    assert "Table reservation" not in state["interview"][0]["options"]
    assert all(check["state"] == "linked" for check in state["evidence"].values())


def test_style_does_not_obscure_outcome_or_amount():
    original = "I need a modern website to get more bookings with a budget of $3,000."
    rows = {row["field"]: row for row in extract(original)}
    assert rows["Objective"]["quote"] == "get more bookings"
    assert rows["Budget"]["quote"] == "$3,000"
    assert rows["Budget"]["status"] == "Confirmed"
    assert rows["Design"]["status"] == "Unclear"
    assert extract("Budget undecided.")[0]["status"] == "Unclear"


def test_clarify_keeps_business_goals_and_leaves_visual_decisions_to_design():
    for original, update in [("Create a website.", False), ("Create a modern website.", False),
                             ("Modernize my website.", True), ("Redesign our website.", True)]:
        state = report(dict(original=original, rows=extract(original), reviewed=[], revision=1))
        objective = next(q for q in state["interview"] if q["field"] == "Objective")
        assert ("What should visitors find easier to do?" == objective["prompt"]) == update
        assert all(q["field"] != "Design" for q in state["interview"])
        assert not any(word in text.lower() for q in state["interview"] for text in [q["prompt"], *q["options"]]
                       for word in ("design", "visual", "palette"))
        assert "Design: To be confirmed" in state["brief"]
        assert state["directions"]["names"]


def test_resuming_an_old_interview_keeps_design_evidence_out_of_the_question_queue():
    original = "Create a website."
    design = dict(id="field-Design", field="Design", prompt="Which visual choices do you prefer?",
                  target=None, parent=None, mode="single", options=["Minimal"])
    source = dict(id="old-answer", type="Questionnaire answer", text="Minimal",
                  turn=dict(question=design, kind="answer", choices=["Minimal"], details="", complete=False))
    row = dict(id="preference", field="Design", question="field-Design", status="Confirmed",
               quote="Minimal", start=0, end=7, source=source["id"])
    draft = report(dict(original=original, rows=[*extract(original), row], reviewed=[], revision=2,
                        sources=[source], deferred={"field-Design":"Decide later"}, revisit="field-Design"))
    assert draft["conversation"] == []
    assert all(q["field"] != "Design" for q in draft["interview"])
    assert draft["evidence"]["preference"]["state"] == "linked"
    assert "Design: Minimal" in draft["brief"]
