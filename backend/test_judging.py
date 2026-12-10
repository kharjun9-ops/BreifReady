from concurrent.futures import ThreadPoolExecutor
import sqlite3
from threading import Barrier

from fastapi.testclient import TestClient
import pytest

from backend import guards, main, provider

HEADERS = {"X-BriefReady": "workspace"}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path / "judge-check.sqlite")
    with TestClient(main.app, headers=HEADERS) as api:
        yield api


def test_same_origin_mutations_body_limit_and_private_headers(client):
    created = client.post("/api/draft", json={"original": "Create a website."},
                          headers={"Origin": "http://testserver", "Sec-Fetch-Site": "same-origin"})
    assert created.status_code == 201, created.text
    assert created.headers["cache-control"] == "no-store"
    assert "frame-ancestors 'none'" in created.headers["content-security-policy"]
    assert "HttpOnly" in created.headers["set-cookie"] and "SameSite=strict" in created.headers["set-cookie"]
    assert client.put("/api/note", json={"version": 0, "text": "Discard"},
                      headers={"Origin": "https://example.invalid"}).status_code == 403
    assert client.get("/api/draft", headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
    with TestClient(main.app, cookies=client.cookies) as without_header:
        assert without_header.delete("/api/draft").status_code == 403
    assert client.post("/api/estimate", content=b"x"*(guards.JSON_LIMIT+1)).status_code == 413
    chunks = (b"x" * 16384 for _ in range(guards.JSON_LIMIT // 16384 + 1))
    assert client.put("/api/note", content=chunks).status_code == 413
    assert client.get("/api/note").json()["text"] == ""
    assert client.get("/api/draft").json()["revision"] == 1


def test_https_public_origin_behind_http_proxy(client, monkeypatch):
    domain = "briefready.example.invalid"
    origin = "https://" + domain
    monkeypatch.setenv("RAILWAY_PUBLIC_DOMAIN", domain)
    monkeypatch.delenv("BRIEFREADY_PUBLIC_ORIGIN", raising=False)
    request = {"original": "Create a website."}
    assert client.post("/api/draft", json=request, headers={"Origin": "https://other.example.invalid"}).status_code == 403
    created = client.post("/api/draft", json=request, headers={"Origin": origin})
    assert created.status_code == 201, created.text
    assert "Secure" in created.headers["set-cookie"]
    assert created.headers["strict-transport-security"] == "max-age=31536000"


def test_expired_session_is_unusable_then_cleaned(client, monkeypatch):
    clock = [2_000_000_000]
    monkeypatch.setattr(main, "time", lambda: clock[0])
    assert client.post("/api/draft", json={"original": "Create a website."}).status_code == 201
    owner = client.cookies.get("briefready")
    assert client.put("/api/note", json={"version": 0, "text": "Expired note"}).status_code == 200
    with main.connection() as db:
        db.execute("INSERT INTO reference_uploads VALUES(?,?,?,?,?,?)", ("old", owner, "old.png", 1, 1, b"png"))
    clock[0] += main.SESSION_SECONDS
    for path in ("/api/draft", "/api/note", "/api/visuals/uploads/old", "/api/brief.pdf?revision=1"):
        assert client.get(path).status_code == 404
    assert client.post("/api/draft", json={"original": "Create another website."}).status_code == 201
    with main.connection() as db:
        for table in ("drafts", "notes", "reference_uploads"):
            assert db.execute(f"SELECT COUNT(*) FROM {table} WHERE owner=?", (owner,)).fetchone()[0] == 0


def test_additive_migration_keeps_previous_draft(tmp_path, monkeypatch):
    path = tmp_path / "legacy.sqlite"
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE drafts(owner TEXT PRIMARY KEY, revision INTEGER, data TEXT NOT NULL)")
        db.execute("INSERT INTO drafts VALUES('old',7,'{}')")
    monkeypatch.setattr(main, "DB", path)
    with main.connection() as db:
        assert db.execute("SELECT owner,revision,data FROM drafts").fetchone() == ("old", 7, "{}")
        assert db.execute("SELECT expires_at FROM drafts").fetchone()[0] > main.time()


def test_rate_budget_and_provider_configuration(monkeypatch):
    now = [1]
    monkeypatch.setattr(guards, "monotonic", lambda: now[0])
    monkeypatch.setitem(guards.LIMITS, "upload", 2)
    limit = guards.RateLimit()
    assert all(limit.allow("test-peer", "upload") for _ in range(2))
    assert not limit.allow("test-peer", "upload")
    assert limit.allow("another-peer", "upload")
    now[0] += guards.WINDOW
    assert limit.allow("test-peer", "upload")

    monkeypatch.setenv("BRIEFREADY_MODEL", "synthetic-test-model")
    monkeypatch.setenv("BRIEFREADY_AI_URL", "http://example.invalid/completions")
    assert not provider.available()
    monkeypatch.setenv("BRIEFREADY_AI_URL", "https://example.invalid/completions")
    assert provider.available() and provider.host() == "example.invalid"
    assert provider.NoRedirects().redirect_request(None,None,302,"",{},"https://other.invalid") is None


def test_approval_and_scope_edit_cannot_lose_snapshot(client):
    state = client.post("/api/draft", json={"original": "Create a website. Require customer login."}).json()
    for field in ("Objective", "Features", "Deliverables"):
        state = client.post("/api/scope", json={"revision":state["revision"],"kind":"finish-field",
                                               "key":"field-"+field}).json()
    criterion = state["criteria"][0]
    state = client.post("/api/review", json={"revision":state["revision"],"kind":"criterion",
                                            "text":criterion["text"],"key":criterion["row"]}).json()
    owner, revision = client.cookies.get("briefready"), state["revision"]
    barrier = Barrier(2)

    def send(method, route, data):
        with TestClient(main.app, headers=HEADERS, cookies={"briefready":owner}) as session:
            barrier.wait(timeout=10)
            return session.request(method, route, json={"revision":revision, **data})

    with ThreadPoolExecutor(max_workers=2) as pool:
        approval = pool.submit(send,"POST","/api/review",{"kind":"approve","reviewed":True})
        edit = pool.submit(send,"PATCH","/api/draft",{"field":"Budget","text":"₹25,000"})
        approved, changed = approval.result(timeout=15), edit.result(timeout=15)
    assert changed.status_code == 200 and approved.status_code in (200,409)
    latest = client.get("/api/draft").json()
    assert latest["revision"] == revision+1
    assert not latest["approval"]["current"]
    assert client.delete(f"/api/draft?revision={revision}").status_code == 409
    assert client.get("/api/draft").json()["revision"] == latest["revision"]
    if approved.status_code == 200:
        assert latest["approval"]["latest"] == approved.json()["approval"]["latest"]
    else:
        assert latest["approval"]["latest"] is None

