"""Bound requests and keep browser access to the workspace same-origin."""
from collections import deque
import os
from threading import Lock
from time import monotonic

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse

from .visuals import MAX_UPLOAD

JSON_LIMIT = 512 * 1024
MUTATING = {"POST", "PUT", "PATCH", "DELETE"}
WINDOW = 60
LIMITS = {"create": 60, "export": 30, "upload": 24, "assist": 12, "write": 240}
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; "
       "frame-ancestors 'none'; form-action 'self'")


def public_origin():
    configured = os.getenv("BRIEFREADY_PUBLIC_ORIGIN", "").strip().rstrip("/")
    if configured:
        return configured
    render_url = os.getenv("RENDER_EXTERNAL_URL", "").strip().rstrip("/")
    if render_url:
        return render_url
    domain = os.getenv("RAILWAY_PUBLIC_DOMAIN", "").strip()
    return f"https://{domain}" if domain else ""


def uses_https(scheme, origin):
    return scheme == "https" or origin.startswith("https://")


class RateLimit:
    def __init__(self):
        self.hits = {}
        self.lock = Lock()
        self.sweep_at = 0

    def allow(self, peer, group):
        with self.lock:
            now = monotonic()
            cutoff = now - WINDOW
            if now >= self.sweep_at:
                self.hits = {key: times for key, times in self.hits.items() if times[-1] > cutoff}
                self.sweep_at = now + WINDOW
            key = (peer, group)
            if key not in self.hits and len(self.hits) >= 4096:
                return False
            times = self.hits.setdefault(key, deque())
            while times and times[0] <= cutoff:
                times.popleft()
            if len(times) >= LIMITS[group]:
                return False
            times.append(now)
            return True


def rate_group(method, path):
    if path == "/api/brief.pdf":
        return "export"
    if path == "/api/assist":
        return "assist"
    if method == "POST" and path == "/api/draft":
        return "create"
    if method == "POST" and path == "/api/visuals/uploads":
        return "upload"
    return "write" if method in MUTATING else None


class WorkspaceGuard:
    def __init__(self, app):
        self.app = app
        self.rate = RateLimit()

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = Headers(scope=scope)
        method, path = scope["method"], scope["path"]
        published_origin = public_origin()
        secure = uses_https(scope["scheme"], published_origin)

        async def send_headers(message):
            if message["type"] == "http.response.start":
                output = MutableHeaders(scope=message)
                output["Referrer-Policy"] = "no-referrer"
                output["X-Content-Type-Options"] = "nosniff"
                output["X-Frame-Options"] = "DENY"
                output["Permissions-Policy"] = "camera=(), geolocation=(), microphone=(self)"
                if path.startswith("/api/") or "text/html" in output.get("content-type", ""):
                    output["Cache-Control"] = "no-store"
                if not path.startswith(("/docs", "/redoc")):
                    output["Content-Security-Policy"] = CSP
                if secure:
                    output["Strict-Transport-Security"] = "max-age=31536000"
            await send(message)

        async def reject(status, detail, extra=None):
            await JSONResponse({"detail": detail}, status, headers=extra)(scope, receive, send_headers)

        if not path.startswith("/api/"):
            await self.app(scope, receive, send_headers)
            return

        origin = headers.get("origin")
        expected = published_origin or (
            scope["scheme"] + "://" + headers.get("host", "")
        )
        if headers.get("sec-fetch-site") == "cross-site" or (origin and origin != expected):
            await reject(403, "Open the BriefReady workspace to make this request.")
            return

        if method in MUTATING and headers.get("x-briefready") != "workspace":
            await reject(403, "Open the BriefReady workspace to save changes.")
            return
        group = rate_group(method, path)
        peer = scope["client"][0] if scope.get("client") else "local"
        if group and not self.rate.allow(peer, group):
            await reject(429, "Too many requests. Wait a minute, then try again.", {"Retry-After": str(WINDOW)})
            return

        if method not in MUTATING:
            await self.app(scope, receive, send_headers)
            return
        limit = MAX_UPLOAD if group == "upload" else JSON_LIMIT
        try:
            length = int(headers.get("content-length", "0"))
        except ValueError:
            await reject(400, "Invalid request length.")
            return
        oversized = "Use an image of 4 MB or less." if group == "upload" else "This request is too large to save."
        if length < 0 or length > limit:
            await reject(413, oversized)
            return

        body = bytearray()
        while True:
            packet = await receive()
            if packet["type"] == "http.disconnect":
                return
            chunk = packet.get("body", b"")
            if len(body) + len(chunk) > limit:
                await reject(413, oversized)
                return
            body.extend(chunk)
            if not packet.get("more_body"):
                break

        buffered = bytes(body)

        async def replay():
            nonlocal buffered
            if buffered is None:
                return await receive()
            data, buffered = buffered, None
            return {"type": "http.request", "body": data, "more_body": False}

        await self.app(scope, replay, send_headers)

