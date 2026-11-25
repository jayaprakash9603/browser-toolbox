"""Pure ASGI middleware, so streaming responses (SSE) pass through untouched."""

from __future__ import annotations

import time
from collections.abc import Callable

import structlog
from fastapi import HTTPException
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.http.context import accept_request_id, bind_request_id, reset_request_id
from app.core.http.problems import PROBLEM_JSON

log = structlog.get_logger("app.access")
QUIET_PATHS = ("/api/v1/meta/health", "/api/v1/meta/ready", "/metrics")

Observer = Callable[[str, str, int, float], None]


def route_template(scope: Scope) -> str:
    route = scope.get("route")
    return str(getattr(route, "path_format", None) or getattr(route, "path", None) or "unmatched")


class RequestContextMiddleware:
    """Request ids (X-Request-Id in and out), one structured access line per request and
    latency metrics. Logs carry the route template, never query strings or bodies."""

    def __init__(self, app: ASGIApp, *, observe: Observer | None = None) -> None:
        self.app = app
        self.observe = observe

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        request_id = accept_request_id(Headers(scope=scope).get("x-request-id"))
        token = bind_request_id(request_id)
        structlog.contextvars.bind_contextvars(request_id=request_id)
        status = 500
        started = time.perf_counter()

        async def send_with_id(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = int(message["status"])
                MutableHeaders(scope=message)["X-Request-Id"] = request_id
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        finally:
            elapsed = time.perf_counter() - started
            template = route_template(scope)
            if self.observe is not None:
                self.observe(scope["method"], template, status, elapsed)
            path = scope.get("path", "")
            emit = log.debug if path in QUIET_PATHS else log.info
            emit(
                "http_request",
                method=scope["method"],
                route=template,
                status=status,
                duration_ms=round(elapsed * 1000, 1),
            )
            structlog.contextvars.unbind_contextvars("request_id")
            reset_request_id(token)


def _problem(status: int, code: str, title: str, detail: str) -> JSONResponse:
    return JSONResponse(
        {
            "type": f"urn:bt:problem:{code}",
            "title": title,
            "status": status,
            "code": code,
            "detail": detail,
        },
        status_code=status,
        media_type=PROBLEM_JSON,
    )


class BodyLimitMiddleware:
    """Rejects oversized bodies early (Content-Length) and while streaming (chunked uploads)."""

    def __init__(
        self,
        app: ASGIApp,
        *,
        max_bytes: int,
        upload_max_bytes: int,
        upload_prefixes: tuple[str, ...] = (),
    ) -> None:
        self.app = app
        self.max_bytes = max_bytes
        self.upload_max_bytes = upload_max_bytes
        self.upload_prefixes = upload_prefixes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = Headers(scope=scope)
        path: str = scope.get("path", "")
        is_upload = headers.get("content-type", "").startswith("multipart/") or any(
            path.startswith(prefix) for prefix in self.upload_prefixes
        )
        limit = self.upload_max_bytes if is_upload else self.max_bytes
        declared = headers.get("content-length")
        if declared and declared.isdigit() and int(declared) > limit:
            response = _problem(
                413, "payload_too_large", "Payload too large", f"Limit is {limit} bytes."
            )
            await response(scope, receive, send)
            return
        received = 0

        async def limited() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise HTTPException(413, f"Limit is {limit} bytes.")
            return message

        await self.app(scope, limited, send)


class SecurityHeadersMiddleware:
    # Swagger UI needs inline assets; every other response (including the hosted auth pages,
    # which send their own stricter policy) gets a deny-all CSP by default.
    DOCS_PREFIXES = ("/api/v1/docs", "/api/v1/openapi.json")

    def __init__(self, app: ASGIApp, *, hsts: bool) -> None:
        self.app = app
        self.hsts = hsts

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path: str = scope.get("path", "")
        relaxed = path.startswith(self.DOCS_PREFIXES)

        async def send_secure(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers.setdefault("X-Content-Type-Options", "nosniff")
                headers.setdefault("Referrer-Policy", "no-referrer")
                headers.setdefault("X-Frame-Options", "DENY")
                headers.setdefault("Cache-Control", "no-store")
                if not relaxed:
                    headers.setdefault(
                        "Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"
                    )
                if self.hsts:
                    headers.setdefault(
                        "Strict-Transport-Security", "max-age=63072000; includeSubDomains"
                    )
            await send(message)

        await self.app(scope, receive, send_secure)
