"""Regression cases for answer quality, competing constraints and durable drafts."""
import json
import os
import sqlite3
import subprocess
import sys
from datetime import date

from fastapi.testclient import TestClient
import pytest

from backend import main
from backend.answers import answer_error
from backend.deadlines import requested_date
from backend.estimates import item_estimate
from backend.test_interview import action


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path / "quality.sqlite")
    with TestClient(main.app, headers={"X-BriefReady": "workspace"}, client=("quality", 50000)) as api:
        yield api


def start(client, text="Create a website."):
    response = client.post("/api/draft", json={"original": text})
    assert response.status_code == 201, response.text
    return response.json()


@pytest.mark.parametrize("field,text", [
    ("Features", "asdasdasd"), ("Features", "ntg"), ("Features", "xyz"), ("Features", "!!!!"),
    ("Audience", "qwerty"), ("Audience", "12345"), ("Objective", "12345"), ("Deadline", "banana"),
    ("Deadline", "2027-02-30"), ("Deadline", "by banana"), ("Budget", "green"),
    ("Deadline", "31 February 2027"), ("Budget", "three weeks"),
    ("Audience", "₹50,000"), ("Features", "tomorrow"),
    ("Content ownership", "12/12/2027"), ("Technical constraints", "yes"),
    ("Acceptance criteria", "okay"), ("Deliverables", "2 months"),
])
def test_invalid_answer_does_not_change_score_or_revision(client, field, text):
    state = start(client)
    response = client.post("/api/scope", json=dict(kind="answer", key="field-"+field,
                           revision=state["revision"], text=text, input_mode="voice"))
    assert response.status_code == 422 and response.json()["detail"]
    assert client.get("/api/draft").json() == state


def test_invalid_edit_cannot_displace_valid_answer(client):
    assert client.post("/api/draft", json={"original": "asdfgh"}).status_code == 422
    state = action(client, start(client), "answer", "field-Features", text="SMS")
    prior = state["conversation"][-1]["id"]
    res = client.post("/api/scope", json=dict(kind="edit-answer", key=prior, text="xxxxx",
                                             revision=state["revision"]))
    assert res.status_code == 422
    assert client.get("/api/draft").json() == state
    for field, answer in [("Features","SSO"), ("Audience","EU"), ("Deadline","By Friday"),
                          ("Deadline","No hard deadline"), ("Deadline","2028-02-29"), ("Budget","₹15,000")]:
        assert answer_error(field, answer) is None


@pytest.mark.parametrize("text", [
    "31 February 2027", "by 31st of February", "Feb 29th, 2027", "29 Feb. 2100", "31-Apr-2028",
    "June 31", "2027/02/31", "31/02/2027", "02/31/2027", "31.04.2027", "00/01/2027",
    "2027-13-01", "2027-01-00", "29 Feb 2028 to 31 April 2028", "0 days", "-3 weeks",
])
def test_impossible_dates_and_durations_are_rejected(text):
    assert answer_error("Deadline", text)
    assert requested_date(text) is None


@pytest.mark.parametrize("text", [
    "29 February 2028", "By February 29th, 2028", "29th of Feb 2028", "29-Feb-2028",
    "2028-02-29", "29/02/2028", "02/29/2028", "29.02.2028",
])
def test_clear_dates_share_the_same_calendar_check_as_the_estimator(text):
    assert answer_error("Deadline", text) is None
    assert requested_date(text) == date(2028, 2, 29)


def test_dates_never_guess_a_year_or_numeric_order():
    for text in ["04/05/2027", "03-04-27", "03/04"]:
        assert "spell out" in answer_error("Deadline", text)
        assert requested_date(text) is None
    for text in ["Within two weeks", "2–3 weeks", "By Friday", "February 29", "June 2027",
                 "Flexible launch date", "No fixed deadline", "Between 5 March 2027 and 10 March 2027"]:
        assert answer_error("Deadline", text) is None
        assert requested_date(text) is None


def test_manual_and_edited_dates_reject_bad_input_without_displacing_evidence(client):
    state = action(client, start(client), "answer", "field-Deadline", text="Within two weeks")
    turn = state["conversation"][-1]["id"]
    row = next(r for r in state["rows"] if r["field"] == "Deadline")
    for method, path, data in [
        ("PATCH", "/api/draft", dict(field="Deadline", row_id=row["id"], complete=True)),
        ("POST", "/api/scope", dict(kind="edit-answer", key=turn)),
        ("POST", "/api/scope", dict(kind="edit-answer", key=turn, choices=["Within a month"])),
    ]:
        response = client.request(method, path, json=dict(**data, revision=state["revision"], text="April 31, 2027"))
        assert response.status_code == 422 and "date doesn’t exist" in response.json()["detail"]
        assert client.get("/api/draft").json() == state


def test_pasted_invalid_date_keeps_original_quote_and_blocks_until_fixed(client):
    original = "Create a website by February 29, 2027."
    state = start(client, original)
    row = next(r for r in state["rows"] if r["field"] == "Deadline")
    assert row["status"] == "Unclear" and "February 29, 2027" in row["quote"]
    assert state["original"][row["start"]:row["end"]] == row["quote"]
    assert "Deadline: To be confirmed" in state["brief"] and not state["estimate"]["client"]["deadline"]
    assert "Evidence needs review" in state["blockers"]
    fixed = action(client, state, "answer", "clarify-"+row["id"], text="29 February 2028")
    assert fixed["original"] == original and "Deadline: 29 February 2028" in fixed["brief"]
    assert "Evidence needs review" not in fixed["blockers"]


def test_pasted_negative_budget_cannot_turn_into_a_positive_amount(client):
    state = start(client, "Build a website. Our budget is -₹500.")
    row = next(r for r in state["rows"] if r["field"] == "Budget")
    assert row["quote"] == "-₹500" and row["status"] == "Unclear"
    assert state["estimate"]["preview"]["budget"]["amount"] is None
    assert "Budget: To be confirmed" in state["brief"]


def test_legacy_impossible_date_cannot_keep_an_approval_current(client):
    state = start(client, "Create a website.")
    for field in ("Deliverables", "Objective"):
        state = action(client, state, "finish-field", "field-"+field)
    state = action(client, state, "answer", "field-Features", choices=["Contact form"])
    state = action(client, state, "answer", "field-Deadline", text="28 February 2027")
    for kind in ["criteria", "approve"]:
        response = client.post("/api/review", json=dict(kind=kind, revision=state["revision"], reviewed=True))
        assert response.status_code == 200, response.text
        state = response.json()
    assert state["approval"]["current"]
    with main.connection() as db:
        # Recreate the same signed draft under the older, permissive validation rules.
        db.execute("UPDATE drafts SET data=replace(data, '28 February 2027', '31 February 2027')")
    reopened = client.get("/api/draft").json()
    assert not reopened["approval"]["current"] and not reopened["approval"]["eligible"]
    assert "31 February 2027" in reopened["approval"]["latest"]["brief"]
    assert "31 February 2027" not in reopened["brief"]
    assert "Deadline: To be confirmed" in reopened["brief"]


def test_opposite_payment_details_do_not_override_the_choice(client):
    state = start(client, "Build a website. Maybe online payments?")
    response = client.post("/api/scope", json=dict(revision=1, kind="answer", key="payment-required",
                                                   choices=["Yes"], text="No online payments"))
    assert response.status_code == 422 and client.get("/api/draft").json() == state
    saved = action(client, state, "answer", "payment-required", choices=["Yes"], text="No refunds")
    assert "No refunds" in saved["brief"]


def test_options_and_text_must_agree(client):
    state = start(client)
    for option, details in [("Booking", "No booking"), ("Contact form", "Do not add a contact form")]:
        response = client.post("/api/scope", json=dict(revision=1, kind="answer", key="field-Features",
                                                       choices=[option], text=details))
        assert response.status_code == 422 and "included and excluded" in response.json()["detail"]
        assert client.get("/api/draft").json() == state


def test_distinct_audiences_and_milestones_can_have_different_requirements(client):
    state = start(client, "Require staff login. No customer login. Prototype by 30 April 2027. Launch by 30 May 2027.")
    assert not any(item["category"] == "Conflict" for item in state["validation"])


def test_budget_checks_reject_irrelevant_amounts_and_accept_indian_grouping():
    for text in ["3 weeks", "10 chairs", "2027-03-20", "₹-100", "-₹1,000", "₹0", "INR 5,0,0", "USD 1.23.45"]:
        assert answer_error("Budget", text)
    for text in ["₹1,00,000", "INR 50000", "USD 1,000.50", "₹50,000 - ₹70,000", "50k", "Request a cost estimate first"]:
        assert answer_error("Budget", text) is None


def test_reopening_an_old_placeholder_keeps_the_evidence_and_offers_correction(client):
    state = action(client, start(client), "answer", "field-Deadline", text="Within a month")
    with main.connection() as db:
        stored = json.loads(db.execute("SELECT data FROM drafts").fetchone()[0])
        row = next(r for r in stored["rows"] if r.get("question") == "field-Deadline")
        source = next(s for s in stored["sources"] if s["id"] == row["source"])
        source["text"] = source["turn"]["details"] = row["quote"] = "banana"
        row["end"] = len(row["quote"])
        with db:
            db.execute("UPDATE drafts SET data=?", (json.dumps(stored),))
    reopened = client.get("/api/draft").json()
    assert reopened["revision"] == state["revision"] and reopened["score"] < state["score"]
    assert "banana" not in reopened["brief"] and reopened["conversation"][-1]["answer"] == "banana"
    corrected = action(client, reopened, "answer", "clarify-" + row["id"], text="Within a month")
    assert corrected["score"] == state["score"]
    assert corrected["conversation"][0]["answer"] == "banana"


def test_long_and_repeated_replies_keep_the_previous_revision(client):
    state = start(client)
    body = dict(kind="answer", key="field-Features", revision=state["revision"], choices=["Contact form"])
    response = client.post("/api/scope", json={**body, "text": "a" * 11999 + "b"})
    assert response.status_code == 422 and client.get("/api/draft").json() == state
    accepted = client.post("/api/scope", json=body).json()
    assert client.post("/api/scope", json=body).status_code == 409
    assert client.get("/api/draft").json() == accepted


def test_custom_additions_to_a_known_option_stay_unpriced(client):
    state = action(client, start(client), "answer", "field-Features",
                   choices=["Contact form"], text="Also build a custom route planner")
    estimate = state["estimate"]
    assert estimate["status"] == "partial" and estimate["preview"]["budget"]["suggested"] is None
    assert any(item["hours"] is None and "route planner" in item["text"] for item in estimate["items"])


def test_cleaned_aliases_preserve_original_evidence_and_scope(client):
    original = "Pls build a web site with a shopping basket. Add shopping cart. Within 2 wks."
    state = start(client, original)
    assert state["original"] == original and "Within 2 weeks" in state["cleaned"]
    assert state["checklist"].lower().count("shopping cart") == 1
    for r in state["rows"]:
        assert state["cleaned"][r["start"]:r["end"]] == r["quote"]
    assert state["estimate"]["preview"]["cost"] == {"low":7000,"high":13000}
    assert state["estimate"]["preview"]["budget"]["suggested"] == 13000


@pytest.mark.parametrize("text,expected", [
    ("Budget ₹50,000. Budget ₹25,000.", "limits-INR"),
    ("Due by 2027-05-01. Due by 2027-06-01.", "limits-date"),
    ("Our deadline is February 28, 2027. Due by 2027-03-10.", "limits-date"),
    ("Require customer login. No customer login.", "login-conflict"),
    ("Include a shopping cart. No shopping cart.", "cart-conflict"),
    ("Include booking. No booking.", "booking-conflict"),
    ("Require delivery. No delivery.", "delivery-conflict"),
])
def test_conflicting_decisions_block_approval(client, text, expected):
    state = start(client, "Create a website. "+text)
    conflict = next(f for f in state["validation"] if f["id"] == expected)
    assert conflict["critical"] and conflict["title"] in state["blockers"]
    assert not state["approval"]["eligible"]
    after = action(client, state, "remove", conflict["rows"][-1])
    assert not any(f["id"] == expected for f in after["validation"])


def test_price_each_selected_page_and_never_guess_unmatched_work():
    def estimate(choices):
        row = dict(id="pages", field="Deliverables", quote=", ".join(choices))
        return item_estimate(row, {}, choices)[0]["hours"]
    assert estimate(["Home page", "About page"]) == {"low":4, "high":8}
    assert estimate(["Home page", "Custom flight simulator"]) is None


def test_storage_error_is_safe_and_retryable(client, monkeypatch):
    def locked(*args, **kwargs):
        raise sqlite3.OperationalError("locked /private/path")
    monkeypatch.setattr(main.sqlite3, "connect", locked)
    response = client.get("/api/draft")
    assert response.status_code == 503 and "/private" not in response.text


def test_saved_scope_survives_fresh_backend_process(client):
    state = action(client, start(client), "answer", "field-Audience", text="Local families")
    # Only a synthetic test session is passed to the isolated process via stdin.
    script = """
import sys, json
from fastapi.testclient import TestClient
from backend.main import app
with TestClient(app) as api:
    assert api.get('/api/draft').status_code == 404
    api.cookies.set('briefready',sys.stdin.read())
    print(json.dumps(api.get('/api/draft').json()))
"""
    result = subprocess.run([sys.executable, "-c", script], input=client.cookies["briefready"],
                            env={**os.environ, "BRIEFREADY_DB": str(main.DB)}, timeout=30,
                            capture_output=True, check=True, text=True)
    assert json.loads(result.stdout) == state
