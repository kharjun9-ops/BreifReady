import json
import os
import secrets
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from datetime import datetime, timezone
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from .domain import FIELDS, extract, report
from . import provider
from .interview import apply_action, reconcile
from .validation import add_source, check_evidence, effective_rows, scope_signature
from . import visuals
from .estimates import EstimateEdit, save_assumptions

app = FastAPI(title="BriefReady")
DB = Path(os.getenv("BRIEFREADY_DB", ".local/briefready.sqlite3"))


@contextmanager
def connection():
    DB.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB)
    try:
        with db:
            db.execute("CREATE TABLE IF NOT EXISTS drafts(owner TEXT PRIMARY KEY, revision INTEGER, data TEXT NOT NULL)")
            db.execute("CREATE TABLE IF NOT EXISTS notes(owner TEXT PRIMARY KEY, version INTEGER NOT NULL, text TEXT NOT NULL)")
            db.execute("""CREATE TABLE IF NOT EXISTS reference_uploads(
                id TEXT PRIMARY KEY, owner TEXT NOT NULL, label TEXT NOT NULL,
                width INTEGER NOT NULL, height INTEGER NOT NULL, image BLOB NOT NULL
            )""")
            db.execute("CREATE INDEX IF NOT EXISTS references_by_owner ON reference_uploads(owner)")
            yield db
    finally:
        db.close()


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method in ("POST", "PATCH", "DELETE") and request.headers.get("x-briefready") != "workspace":
        return Response(status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


class Intake(BaseModel):
    original: str = Field(min_length=1, max_length=12000)
    input_mode: Literal["text", "voice"] = "text"


class Edit(BaseModel):
    revision: int
    field: str
    text: str = Field(max_length=12000)
    row_id: str | None = None
    confirmed: bool = True
    complete: bool = False
    not_applicable: bool = False


def current(db, request):
    owner = request.cookies.get("briefready")
    row = db.execute("SELECT data FROM drafts WHERE owner=?", (owner,)).fetchone()
    if not row:
        raise HTTPException(404, "No saved draft")
    return owner, json.loads(row[0])


def at_revision(db, request, revision):
    db.execute("BEGIN IMMEDIATE")
    owner, project = current(db, request)
    if revision != project["revision"]:
        raise HTTPException(409, "This draft changed. Reload to review the latest revision.")
    return owner, project


def persist(db, owner, project, revision):
    if not db.execute("UPDATE drafts SET revision=?, data=? WHERE owner=? AND revision=?",
                      (project["revision"], json.dumps(project), owner, revision)).rowcount:
        raise HTTPException(409, "This draft changed. Reload to review the latest revision.")


def save_scope(db, owner, project, before, source=None, resolution_text=None):
    # Re-evaluate dependencies using the same evidence gate as the review UI.
    reconcile(project, effective_rows(project, check_evidence(project)))
    revision = project["revision"]
    project["revision"] += 1
    after = report(project)
    remaining = {i["id"] for i in after["validation"]}
    resolved = [i for i in before["validation"] if i["category"]=="Conflict" and i["id"] not in remaining]
    if resolved and (source or resolution_text):
        source = source or add_source(project, "Scope decision", resolution_text)
        records = project.setdefault("conflict_resolutions", [])
        for conflict in resolved:
            records.append(dict(id=conflict["id"], title=conflict["title"], source=source,
                                revision=project["revision"]))
    persist(db, owner, project, revision)
    return report(project) if resolved else after


@app.get("/api/draft")
def resume(request: Request):
    with connection() as db:
        return report(current(db, request)[1])


@app.get("/api/provider")
def provider_status():
    from urllib.parse import urlparse
    return {"enabled": provider.available(), "host": urlparse(os.getenv("BRIEFREADY_AI_URL","")).hostname}


@app.post("/api/assist")
def assist(request: Request, revision: int):
    if not provider.available():
        raise HTTPException(503, "External analysis is unavailable. Your local draft is saved.")
    with connection() as db:
        owner, project = current(db, request)
    if project["revision"] != revision:
        raise HTTPException(409, "Reload the latest draft before analysis.")
    try:
        extra = provider.candidates(project["original"])
    except (OSError, ValueError, KeyError, IndexError, TypeError):
        raise HTTPException(502, "External analysis failed. Your local draft is saved.")
    with connection() as db:
        owner, project = at_revision(db, request, revision)
        seen = {(r["field"], r["quote"]) for r in project["rows"]}
        before = report(project)
        added = False
        for row in extra:
            key = (row["field"], row["quote"])
            if key not in seen:
                project["rows"].append(dict(**row, id=secrets.token_hex(8)))
                seen.add(key)
                added = True
        return save_scope(db, owner, project, before) if added else before


@app.post("/api/draft", status_code=201)
def create(body: Intake, request: Request, response: Response):
    if not body.original.strip():
        raise HTTPException(422, "Enter a project request.")
    owner = secrets.token_urlsafe(32)
    project = dict(original=body.original, input_mode=body.input_mode, rows=extract(body.original),
                   reviewed=[], sources=[], revision=1)
    with connection() as db:
        if db.execute("SELECT 1 FROM drafts WHERE owner=?", (request.cookies.get("briefready"),)).fetchone():
            raise HTTPException(409, "A draft already exists. Reload to resume.")
        db.execute("INSERT INTO drafts VALUES(?,?,?)", (owner, 1, json.dumps(project)))
    response.set_cookie("briefready", owner, httponly=True, samesite="strict", secure=request.url.scheme=="https", max_age=2592000)
    return report(project)


@app.patch("/api/draft")
def edit(body: Edit, request: Request):
    if body.field not in [f[0] for f in FIELDS]+["Other"] or not body.text.strip():
        raise HTTPException(422, "Enter a decision and select a valid field.")
    with connection() as db:
        owner, project = at_revision(db, request, body.revision)
        before = report(project)
        rid = body.row_id or secrets.token_hex(8)
        old = next((r for r in project["rows"] if r["id"] == rid), None)
        excluded = project.setdefault("not_applicable", {})
        if body.not_applicable and (body.field == "Other" or any(r["field"] == body.field for r in project["rows"])):
            raise HTTPException(422, "A field with recorded evidence must be reviewed individually.")
        if body.not_applicable and body.field == "Acceptance criteria" and before["criteria"]:
            raise HTTPException(422, "Confirmed features require reviewed acceptance criteria.")
        if body.row_id and not old:
            raise HTTPException(404, "Unknown requirement")
        if rid == visuals.VISUAL_ROW or (old and visuals.superseded(project, old)):
            raise HTTPException(422, "Manage this design decision in Visuals.")
        source = add_source(project, "User decision", body.text)
        project["rows"] = [r for r in project["rows"] if r["id"] != rid]
        if body.not_applicable:
            excluded[body.field] = body.text
        else:
            excluded.pop(body.field, None)
            project["rows"].append(dict(id=rid, field=body.field, quote=body.text, start=0, end=len(body.text),
                                        source=source, status="Confirmed" if body.confirmed else "Unclear"))
            if old and old.get("priority") and old["priority"] != "Won't have":
                project["rows"][-1]["priority"] = old["priority"]
            if old and old["field"] == body.field:
                for key in ("question","parent"):
                    if key in old:
                        project["rows"][-1][key] = old[key]
        project["reviewed"] = [f for f in project["reviewed"] if f not in (body.field, old and old["field"])]
        if body.complete and body.confirmed:
            project["reviewed"].append(body.field)
        return save_scope(db, owner, project, before, source)


@app.delete("/api/draft", status_code=204)
def delete(request: Request, response: Response):
    with connection() as db:
        owner, _ = current(db, request)
        db.execute("DELETE FROM drafts WHERE owner=?", (owner,))
        db.execute("DELETE FROM notes WHERE owner=?", (owner,))
        db.execute("DELETE FROM reference_uploads WHERE owner=?", (owner,))
    response.delete_cookie("briefready")


class ScopeAction(BaseModel):
    revision: int
    kind: str
    key: str
    text: str = Field(default="", max_length=12000)
    choices: list[str] = Field(default_factory=list, max_length=20)
    complete: bool = False
    input_mode: Literal["text", "voice"] = "text"


@app.post("/api/scope")
def change_scope(body: ScopeAction, request: Request):
    with connection() as db:
        owner, project = at_revision(db, request, body.revision)
        before = report(project)
        original_count = len(project["sources"])
        row = next((r for r in project["rows"] if r["id"]==body.key), None)
        if row and (row["id"] == visuals.VISUAL_ROW or visuals.superseded(project, row)):
            raise HTTPException(422, "Manage this design decision in Visuals.")
        try:
            apply_action(project, body, before)
        except ValueError as e:
            raise HTTPException(422, str(e))
        source = project["sources"][-1]["id"] if len(project["sources"]) > original_count else None
        resolution = f"{'Removed' if body.kind=='remove' else 'Updated priority for'}: {row['quote']}" if row else None
        return save_scope(db, owner, project, before, source, resolution)


class ReviewAction(BaseModel):
    revision: int
    kind: Literal["dependency", "criterion", "approve"]
    key: str = Field(default="", max_length=100)
    text: str = Field(default="", max_length=12000)
    reviewed: bool = False


@app.post("/api/review")
def review_scope(body: ReviewAction, request: Request):
    with connection() as db:
        owner, project = at_revision(db, request, body.revision)
        state = report(project)
        if body.kind == "approve":
            if not body.reviewed or not state["approval"]["eligible"]:
                raise HTTPException(422, "Review the handoff and resolve all blocking decisions before approval.")
            if state["approval"]["current"]:
                return state
            snapshot = {key: state[key] for key in (
                "original", "rows", "evidence", "validation", "criteria", "brief", "checklist", "questions", "score", "estimate"
            )}
            if state["visuals"]["approved"]:
                snapshot["visuals"] = state["visuals"]
            project.setdefault("approval_log", []).append(dict(
                revision=body.revision, approved_at=datetime.now(timezone.utc).isoformat(), **snapshot
            ))
            persist(db, owner, project, body.revision)
            return report(project)
        text = body.text.strip()
        if not text or text.lower().strip(".!? ") in ("tbd", "not sure", "unsure", "decide later", "to be confirmed", "pending", "unknown"):
            raise HTTPException(422, "Enter the agreed decision before saving.")
        if body.kind == "dependency":
            dependency = next((i for i in state["validation"] if i["id"]==body.key and i["decision"]), None)
            if not dependency:
                raise HTTPException(422, "This dependency is no longer open for review.")
            source = add_source(project, "Dependency decision", text)
            project.setdefault("dependency_decisions", {})[body.key] = dict(basis=dependency["decision"], source=source)
        else:
            criterion = next((c for c in state["criteria"] if c["row"] == body.key), None)
            if not criterion:
                raise HTTPException(422, "A reviewed criterion must refer to a confirmed feature.")
            row = next(r for r in project["rows"] if r["id"] == body.key)
            source = add_source(project, "Reviewed acceptance criterion", text)
            project.setdefault("criteria_decisions", {})[body.key] = dict(basis=scope_signature(row), source=source)
        return save_scope(db, owner, project, state, source)


@app.post("/api/estimate")
def change_estimate(body: EstimateEdit, request: Request):
    with connection() as db:
        owner, project = at_revision(db, request, body.revision)
        before = report(project)
        try:
            changed = save_assumptions(project, before, body)
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        return save_scope(db, owner, project, before) if changed else before


@app.get("/api/brief.pdf")
def export_brief(request: Request, revision: int, appendix: bool = True):
    from .brief_pdf import REFS, build_pdf

    images = []
    with connection() as db:
        db.execute("BEGIN")
        owner, project = current(db, request)
        if revision != project["revision"]:
            raise HTTPException(409, "This draft changed. Reload before downloading its current revision.")
        state = report(project)
        handoff = state["approval"]["latest"] if state["approval"]["current"] else state
        direction = handoff.get("visuals", {})
        if appendix and direction.get("approved"):
            for key, label, *_ in visuals.CATALOGUE:
                if key in direction["assets"]:
                    path = REFS / (key + ".png")
                    if path.is_file():
                        images.append((label + " | " + visuals.OWN_ASSETS, path.read_bytes()))
            for key in direction["uploads"]:
                row = db.execute("SELECT label,image FROM reference_uploads WHERE owner=? AND id=?",
                                 (owner, key)).fetchone()
                if row:
                    images.append((row[0] + " | Client upload", row[1]))
    output = build_pdf(state, appendix, images)
    designation = "approved" if state["approval"]["current"] else "draft"
    return Response(output, media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="BriefReady-{designation}-r{revision}.pdf"',
        "X-Content-Type-Options": "nosniff",
    })


@app.get("/api/visuals/catalogue")
def reference_catalogue():
    return visuals.catalogue()


@app.get("/api/visuals/uploads")
def list_uploads(request: Request):
    with connection() as db:
        owner, _ = current(db, request)
        rows = db.execute("SELECT id,label,width,height FROM reference_uploads WHERE owner=? ORDER BY rowid",
                          (owner,))
        return [dict(id=key, label=label, width=width, height=height) for key,label,width,height in rows]


def persist_upload(request, data, filename):
    with connection() as db:
        db.execute("BEGIN IMMEDIATE")
        owner, _ = current(db, request)
        count = db.execute("SELECT COUNT(*) FROM reference_uploads WHERE owner=?", (owner,)).fetchone()[0]
        if count >= visuals.MAX_UPLOADS:
            raise HTTPException(422, "Remove an image before uploading another.")
        key = visuals.upload_id()
        label = visuals.filename_label(filename)
        image, width, height = data
        db.execute("INSERT INTO reference_uploads VALUES(?,?,?,?,?,?)", (key,owner,label,width,height,image))
        return dict(id=key,label=label,width=width,height=height)


def require_upload_draft(request):
    with connection() as db:
        current(db, request)


@app.post("/api/visuals/uploads", status_code=201)
async def add_upload(request: Request, filename: str = "Reference image"):
    await run_in_threadpool(require_upload_draft, request)
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > visuals.MAX_UPLOAD:
            raise HTTPException(413, "Use an image of 4 MB or less.")
        raw.extend(chunk)
    try:
        data = await run_in_threadpool(visuals.normalize_image, raw)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    return await run_in_threadpool(persist_upload, request, data, filename)


@app.get("/api/visuals/uploads/{key}")
def read_upload(request: Request, key: str):
    with connection() as db:
        owner, _ = current(db, request)
        image = db.execute("SELECT image FROM reference_uploads WHERE owner=? AND id=?", (owner,key)).fetchone()
        if not image:
            raise HTTPException(404, "Reference image unavailable.")
        return Response(image[0], media_type="image/png", headers={"X-Content-Type-Options": "nosniff"})


@app.delete("/api/visuals/uploads/{key}")
def remove_upload(request: Request, key: str, revision: int):
    with connection() as db:
        owner, project = at_revision(db, request, revision)
        if not db.execute("DELETE FROM reference_uploads WHERE owner=? AND id=?", (owner,key)).rowcount:
            raise HTTPException(404, "Reference image unavailable.")
        before = report(project)
        direction = visuals.visual_view(project)
        if key not in direction["uploads"]:
            return before
        visuals.clear_approved_direction(project)
        direction.update(uploads=[image for image in direction["uploads"] if image != key],
                         approved=False, source=None, resolved={})
        return save_scope(db, owner, project, before)


@app.post("/api/visuals")
def save_visuals(body: visuals.Direction, request: Request):
    with connection() as db:
        owner, project = at_revision(db, request, body.revision)
        before = report(project)
        uploads = dict(db.execute("SELECT id,label FROM reference_uploads WHERE owner=?", (owner,)))
        try:
            changed = visuals.apply_direction(project, before, body, uploads)
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        return save_scope(db, owner, project, before) if changed else before


class Note(BaseModel):
    version: int
    text: str = Field(max_length=12000)


@app.get("/api/note")
def read_note(request: Request):
    with connection() as db:
        owner, _ = current(db, request)
        note = db.execute("SELECT version,text FROM notes WHERE owner=?", (owner,)).fetchone()
        return dict(version=note[0],text=note[1]) if note else dict(version=0,text="")


@app.put("/api/note")
def save_note(body: Note, request: Request):
    if request.headers.get("x-briefready") != "workspace":
        raise HTTPException(403)
    with connection() as db:
        db.execute("BEGIN IMMEDIATE")
        owner, _ = current(db, request)
        db.execute("INSERT OR IGNORE INTO notes VALUES(?,0,'')",(owner,))
        if not db.execute("UPDATE notes SET text=?,version=version+1 WHERE owner=? AND version=?",
                          (body.text,owner,body.version)).rowcount:
            raise HTTPException(409,"Notes changed in another tab. Copy your text before reloading.")
        return dict(version=body.version+1,text=body.text)

