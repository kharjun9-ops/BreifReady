"""Serve the built landing page, workspace, and API from one origin."""
import os
from pathlib import Path

from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import uvicorn

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend" / "dist"
os.environ.setdefault("BRIEFREADY_DB", str(ROOT / ".local" / "judge-demo.sqlite3"))

from .main import app, connection

if not (FRONTEND / "index.html").is_file():
    raise SystemExit("Build the frontend first: from frontend/ run npm ci and npm run build.")


@app.get("/healthz", include_in_schema=False)
def health():
    with connection() as db:
        db.execute("SELECT 1").fetchone()
    return {"status": "ok"}


@app.get("/workspace", include_in_schema=False)
@app.get("/workspace/", include_in_schema=False)
def workspace_page():
    return FileResponse(FRONTEND / "index.html")


app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="landing")

if __name__ == "__main__":
    port = int(os.getenv("BRIEFREADY_DEMO_PORT") or os.getenv("PORT", "5180"))
    host = os.getenv("BRIEFREADY_BIND_HOST", "127.0.0.1")
    uvicorn.run(app, host=host, port=port, access_log=False)
