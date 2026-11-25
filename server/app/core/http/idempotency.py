"""`Idempotency-Key` for POST: a retried request with the same key and body replays the stored
response instead of running twice. Keys are scoped to the caller (user id, or a fingerprint of
the client address for guests) and expire after a day. Streams and 5xx responses are not kept."""

from __future__ import annotations

import hashlib
from collections.abc import Callable
from datetime import timedelta

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.clock import utcnow
from app.core.container import Container, ServiceKey
from app.core.db.engine import Database
from app.core.db.tables import IdempotencyKeyRow
from app.core.http.client import TOKEN_HASHER
from app.core.http.problems import PROBLEM_JSON
from app.core.security.principal import PRINCIPAL_RESOLVER

DATABASE = ServiceKey[Database]("core.database")
TTL = timedelta(hours=24)
MAX_STORED_BODY = 256 * 1024


def _problem(status: int, code: str, detail: str) -> JSONResponse:
    return JSONResponse(
        {
            "type": f"urn:bt:problem:{code}",
            "title": "Idempotency conflict",
            "status": status,
            "code": code,
            "detail": detail,
        },
        status_code=status,
        media_type=PROBLEM_JSON,
    )


class IdempotencyMiddleware:
    def __init__(self, app: ASGIApp, *, container: Callable[[], Container]) -> None:
        self.app = app
        self.container = container

    def _caller(self, scope: Scope, headers: Headers, container: Container) -> str:
        authorization = headers.get("authorization", "")
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() == "bearer" and token and container.has(PRINCIPAL_RESOLVER):
            subject = container.resolve(PRINCIPAL_RESOLVER).subject_hint(token.strip())
            if subject:
                return f"user:{subject}"
        client = scope.get("client") or ("unknown", 0)
        return "anon:" + container.resolve(TOKEN_HASHER).fingerprint(str(client[0]), purpose="idem")

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] != "POST":
            await self.app(scope, receive, send)
            return
        headers = Headers(scope=scope)
        key = headers.get("idempotency-key")
        container = self.container()
        if key is None or not container.has(DATABASE):
            await self.app(scope, receive, send)
            return
        if not 8 <= len(key) <= 255 or not key.isprintable():
            await _problem(400, "idempotency.invalid_key", "Use 8-255 printable characters.")(
                scope, receive, send
            )
            return

        chunks: list[bytes] = []
        while True:
            message = await receive()
            if message["type"] != "http.request":
                break
            chunks.append(message.get("body", b""))
            if not message.get("more_body", False):
                break
        body = b"".join(chunks)
        path = scope.get("path", "")
        digest = hashlib.sha256(
            b"\x00".join([b"POST", path.encode(), scope.get("query_string", b""), body])
        ).hexdigest()
        caller = self._caller(scope, headers, container)
        db = container.resolve(DATABASE)
        now = utcnow()

        async with db.transaction() as session:
            existing = (
                await session.execute(
                    select(IdempotencyKeyRow).where(
                        IdempotencyKeyRow.scope == caller, IdempotencyKeyRow.key == key
                    )
                )
            ).scalar_one_or_none()
            if existing is not None and existing.expires_at <= now:
                await session.delete(existing)
                existing = None
        if existing is not None:
            if existing.request_hash != digest:
                await _problem(
                    422, "idempotency.key_reused", "This key was used for a different request."
                )(scope, receive, send)
            elif existing.status != "completed":
                await _problem(
                    409, "idempotency.in_progress", "The original request is still running."
                )(scope, receive, send)
            else:
                await self._replay(existing, send)
            return

        try:
            async with db.transaction() as session:
                session.add(
                    IdempotencyKeyRow(
                        scope=caller,
                        key=key,
                        request_hash=digest,
                        method="POST",
                        path=path[:255],
                        expires_at=now + TTL,
                    )
                )
        except IntegrityError:
            await _problem(
                409, "idempotency.in_progress", "The original request is still running."
            )(scope, receive, send)
            return

        replayed = False

        async def replay_receive() -> Message:
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": body, "more_body": False}
            return await receive()

        status = 500
        content_type = ""
        captured: list[bytes] = []
        size = 0
        streaming = False

        async def capture(message: Message) -> None:
            nonlocal status, content_type, size, streaming
            if message["type"] == "http.response.start":
                status = int(message["status"])
                content_type = Headers(raw=message.get("headers", [])).get("content-type", "")
                streaming = content_type.startswith("text/event-stream")
            elif message["type"] == "http.response.body" and not streaming:
                chunk = message.get("body", b"")
                size += len(chunk)
                if size <= MAX_STORED_BODY:
                    captured.append(chunk)
            await send(message)

        try:
            await self.app(scope, replay_receive, capture)
        finally:
            keep = status < 500 and not streaming and size <= MAX_STORED_BODY
            async with db.transaction() as session:
                if keep:
                    row = (
                        await session.execute(
                            select(IdempotencyKeyRow).where(
                                IdempotencyKeyRow.scope == caller, IdempotencyKeyRow.key == key
                            )
                        )
                    ).scalar_one()
                    row.status = "completed"
                    row.response_status = status
                    row.response_type = content_type[:120] or None
                    row.response_body = b"".join(captured)
                else:
                    await session.execute(
                        delete(IdempotencyKeyRow).where(
                            IdempotencyKeyRow.scope == caller, IdempotencyKeyRow.key == key
                        )
                    )

    async def _replay(self, row: IdempotencyKeyRow, send: Send) -> None:
        start: Message = {
            "type": "http.response.start",
            "status": row.response_status or 200,
            "headers": [],
        }
        headers = MutableHeaders(scope=start)
        if row.response_type:
            headers["Content-Type"] = row.response_type
        headers["Idempotent-Replayed"] = "true"
        body = row.response_body or b""
        headers["Content-Length"] = str(len(body))
        await send(start)
        await send({"type": "http.response.body", "body": body, "more_body": False})


async def purge_expired_keys(db: Database) -> int:
    async with db.transaction() as session:
        result = await session.execute(
            delete(IdempotencyKeyRow).where(IdempotencyKeyRow.expires_at <= utcnow())
        )
    return int(getattr(result, "rowcount", 0) or 0)
