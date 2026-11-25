from __future__ import annotations

import json
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import APIRouter, Query, Request
from sse_starlette import EventSourceResponse, ServerSentEvent

from app.core.container import Container
from app.core.http.access import PUBLIC, OptionalPrincipal
from app.core.services import METRICS, REALTIME

PING_SECONDS = 15


def build_router() -> APIRouter:
    router = APIRouter(tags=["events"])

    @router.get(
        "/stream",
        operation_id="streamEvents",
        openapi_extra=PUBLIC,
        response_class=EventSourceResponse,
        responses={200: {"content": {"text/event-stream": {}}, "description": "Event stream"}},
    )
    async def stream(
        request: Request,
        principal: OptionalPrincipal,
        last_event_id: Annotated[str | None, Query(alias="lastEventId", max_length=64)] = None,
    ) -> EventSourceResponse:
        """Broadcast events reach everyone; user events only reach that user's signed-in
        connections. Reconnect with `Last-Event-ID` to replay what was missed."""
        container: Container = request.app.state.container
        broker = container.resolve(REALTIME)
        metrics = container.resolve(METRICS)
        resume = (request.headers.get("last-event-id") or last_event_id or "").strip()
        resume_id = int(resume) if resume.isdigit() else None
        user_id = principal.user_id if principal else None

        async def events() -> AsyncIterator[ServerSentEvent]:
            metrics.sse_clients.inc()
            try:
                yield ServerSentEvent(
                    data=json.dumps({"signed_in": user_id is not None}), event="ready"
                )
                async for event in broker.stream(user_id, resume_id):
                    if await request.is_disconnected():
                        break
                    payload: dict[str, Any] = dict(event.data)
                    yield ServerSentEvent(
                        data=json.dumps(payload), event=event.type, id=str(event.id)
                    )
            finally:
                metrics.sse_clients.dec()

        return EventSourceResponse(
            events(),
            ping=PING_SECONDS,
            headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
        )

    return router
