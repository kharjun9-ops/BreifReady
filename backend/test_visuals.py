from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image, PngImagePlugin

from backend import main


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path / "visuals.sqlite")
    with TestClient(main.app, headers={"X-BriefReady": "workspace"}) as api:
        yield api


def start(client, original="Build a modern website quickly.", **data):
    return client.post("/api/draft", json=dict(original=original, **data)).json()


def save(client, state, expected=200, **direction):
    outcome = client.post("/api/visuals", json=dict(revision=state["revision"], **direction))
    assert outcome.status_code == expected, outcome.text
    return outcome.json()


def png():
    image = Image.new("RGB", (200, 120), "#1b3929")
    info = PngImagePlugin.PngInfo()
    info.add_text("private-message", "strip this metadata")
    data = BytesIO()
    image.save(data, format="PNG", pnginfo=info)
    return data.getvalue()


def test_confirm_only_explicit_design_attributes(client):
    state = start(client)
    unclear = next(row for row in state["rows"] if row["field"] == "Design")
    state = save(client, state, assets=["minimalist", "luxury"])
    assert not state["visuals"]["approved"]
    assert "Minimalist" not in state["brief"]
    assert "Luxur" not in state["checklist"]
    save(client, state, expected=422, assets=["minimalist"], confirm=True)
    state = save(client, state, assets=["minimalist", "luxury"], palette="navy", layout="grid",
                 attributes={"Spacing": "Wide margins and generous space between sections"},
                 replaces=[unclear["id"]], confirm=True)
    assert state["visuals"]["approved"]
    assert "Spacing: Wide margins" in state["brief"] and "Navy and white" in state["brief"]
    assert "Minimalist (Original reference artwork created for Team TechChase)" in state["brief"]
    assert "luxury" not in state["checklist"].lower()
    row = next(row for row in state["rows"] if row.get("visual"))
    assert state["evidence"][row["id"]]["state"] == "linked"
    assert state["evidence"][row["id"]]["source"] == "Approved visual attributes"
    assert not any(q["field"] == "Design" for q in state["interview"])
    assert state["original"] == "Build a modern website quickly."
    save(client, state, expected=422, links=[dict(url="javascript:alert(1)")])
    save(client, state, expected=422, links=[dict(url="https://example.com@external.example/")])
    state = save(client, state, assets=["minimalist"])
    assert not state["visuals"]["approved"]
    assert "Wide margins" not in state["brief"]
    assert any(r["id"] == unclear["id"] for r in state["rows"])


def test_upload_is_normalized_private_and_revocable(client):
    state = start(client)
    route = "/api/visuals/uploads"
    assert client.post(route, content=b"<svg></svg>").status_code == 422
    assert client.post(route, content=b"x" * (main.visuals.MAX_UPLOAD + 1)).status_code == 413
    response = client.post(route, params={"filename": "../Screenshot.png"}, content=png())
    assert response.status_code == 201, response.text
    upload = response.json()
    assert upload["label"] == "Screenshot.png"
    file_url = route + "/" + upload["id"]
    rendered = client.get(file_url)
    assert rendered.headers["content-type"] == "image/png"
    with Image.open(BytesIO(rendered.content)) as normalized:
        assert normalized.size == (200, 120) and "private-message" not in normalized.info
    with TestClient(main.app, headers={"X-BriefReady": "workspace"}) as other:
        foreign = start(other)
        assert other.get(file_url).status_code == 404
        assert other.get(route).json() == []
        save(other, foreign, expected=422, uploads=[upload["id"]], palette="navy", confirm=True)
    state = save(client, state, uploads=[upload["id"]], palette="navy", confirm=True)
    assert "Screenshot.png (Client upload)" in state["brief"]
    removed = client.delete(file_url, params={"revision": state["revision"]})
    assert removed.status_code == 200, removed.text
    assert not removed.json()["visuals"]["approved"]
    assert "Screenshot.png" not in removed.json()["brief"]
    assert client.get(file_url).status_code == 404
    assert client.post(route, content=png()).status_code == 201
    assert client.delete("/api/draft").status_code == 204
    with main.connection() as db:
        assert db.execute("SELECT COUNT(*) FROM reference_uploads").fetchone()[0] == 0


def test_reviewed_speech_stays_in_normal_evidence_pipeline(client):
    state = start(client, original="Create a website. Require customer login.", input_mode="voice")
    assert {item["source"] for item in state["evidence"].values()} == {"Reviewed request transcript"}
    q = state["interview"][0]
    outcome = client.post("/api/scope", json=dict(revision=state["revision"], kind="answer", key=q["id"],
                                                  text="Clients can book an appointment.", input_mode="voice"))
    assert outcome.status_code == 200, outcome.text
    assert any(e["source"] == "Reviewed answer transcript" for e in outcome.json()["evidence"].values())



@pytest.mark.parametrize("request_text,key", [
    ("Modern technology website", "technology"),
    ("Create a luxury jewelry shop", "jewellery"),
    ("Create a bakery website with AI chat", "bakery"),
    ("A modern website", "studio"),
    ("I want a vintage photography website", "portfolio"),
])
def test_relevant_artwork(request_text, key):
    from backend.directions import directions
    from backend.brief_pdf import REFS
    result = directions(request_text)
    assert result["collection"] == key
    assert len(set(result["names"])) == 10
    if "photography" in request_text:
        assert all("photography" in name for name in result["names"])
    for i in range(10):
        with Image.open(REFS.parent / "themes" / f"{key}-{i}.webp") as image:
            image.verify()


def test_confirmed_theme_and_pdf(client):
    from pypdf import PdfReader
    state = start(client, "I need a bakery website.")
    slide = dict(name="Home", theme="Rustic sourdough", artwork="bakery-0", font="Georgia",
                 icons=True, icon="Sun", size=16, background="#302210", accent="#ffcc00", ink="#ffffff")
    save(client, state, expected=422, slides=[dict(slide, artwork="technology-0")])
    state = save(client, state, slides=[slide])
    assert "Rustic sourdough" not in state["brief"]
    state = save(client, state, slides=[slide], confirm=True)
    assert "Rustic sourdough" in state["brief"] and "icons on (Sun)" in state["brief"]
    pdf = client.get("/api/brief.pdf", params={"revision": state["revision"]})
    assert pdf.status_code == 200
    assert any("AI-generated inspiration" in p.extract_text() for p in PdfReader(BytesIO(pdf.content)).pages)


def test_pdf_design_sheets_follow_saved_revision_and_keep_repeated_artwork(client):
    from pypdf import PdfReader
    state = start(client, "Create a clothing website.")
    slide = dict(name="Home", theme="Dark Elegance", artwork="fashion-2", font="Georgia",
                 icons=True, icon="Heart", size=16, background="#191510", accent="#e6bd73", ink="#f7efe1",
                 composition="Masthead", photo=8)
    slides = [slide, dict(slide, name="Shop & discover", navigation="Compact")]
    state = save(client, state, slides=slides)
    def sheets(revision, count, appendix=True):
        return client.get("/api/brief.pdf", params=dict(revision=revision, layout_pages=count, appendix=appendix))

    assert sheets(state["revision"], 2).status_code == 409
    state = save(client, state, slides=slides, confirm=True)
    revision = state["revision"]
    assert sheets(revision - 1, 2).status_code == 409
    assert sheets(revision, 1).status_code == 409
    assert sheets(revision, 2, False).status_code == 409
    assert len(PdfReader(BytesIO(sheets(revision, 0, False).content)).pages) == 1
    response = sheets(revision, 2)
    assert response.headers["X-BriefReady-Layouts"] == "2"
    pages = PdfReader(BytesIO(response.content)).pages
    for i, (page, saved) in enumerate(zip(pages[-2:], slides), 1):
        text = page.extract_text()
        assert f"Design {i} of 2" in text and saved["name"] in text and saved["theme"] in text
    assert all(not page.images for page in pages)


@pytest.mark.parametrize("topic,key,action", [
    ("modern clothing", "fashion", "Shop the collection"),
    ("Italian restaurant", "restaurant", "Book a table"),
    ("healthcare clinic", "health", "Book a visit"),
    ("education", "education", "Find a course"),
    ("real estate", "property", "Explore homes"),
    ("pottery studio with bookings", "studio", "Book now"),
])
def test_homepage_purpose(topic, key, action):
    from backend.directions import directions
    from backend.brief_pdf import REFS
    data = directions("Create a website for my " + topic)
    assert data["collection"] == key and data["action"] == action
    assert len(set(data["names"])) == 10 and len(data["pages"]) == 5
    for i in range(20 if key == "fashion" else 10):
        with Image.open(REFS.parent / "themes" / f"{key}-{i}.webp") as image:
            image.verify()


def test_upload_as_campaign_image(client):
    state = start(client, "Modern fashion website")
    slide = dict(name="Home", theme="Dark Elegance", artwork="fashion-2", font="Georgia",
                 icons=True, size=16, background="#191510", accent="#e6bd73", ink="#f7efe1",
                 button="#f5ebd9", shape="Pill", composition="Full", navigation="Compact", photo=11)
    key = client.post("/api/visuals/uploads", params={"filename":"Screenshot.png"}, content=png()).json()["id"]
    slide["upload"] = key
    save(client, state, slides=[slide], expected=422)
    state = save(client, state, slides=[slide], uploads=[key], confirm=True)
    assert "Pill button #f5ebd9, Screenshot.png" in state["brief"]
    state = client.delete(f"/api/visuals/uploads/{key}?revision={state['revision']}").json()
    assert not state["visuals"]["approved"] and not state["visuals"]["slides"][0]["upload"]
