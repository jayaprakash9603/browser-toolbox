from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.modules.notifications.api import NOTIFICATIONS_SERVICE
from app.modules.notifications.application.service import NotificationsService


class NotificationOut(BaseModel):
    id: str
    kind: str
    title: str
    body: str
    read_at: datetime | None
    created_at: datetime


Notifications = Annotated[NotificationsService, Depends(inject(NOTIFICATIONS_SERVICE))]


def build_router() -> APIRouter:
    router = APIRouter(tags=["notifications"])

    @router.get("", operation_id="notificationsList", openapi_extra=AUTHENTICATED)
    async def list_notifications(
        principal: CurrentPrincipal,
        service: Notifications,
        limit: Annotated[int, Query(ge=1, le=100)] = 50,
    ) -> list[NotificationOut]:
        rows = await service.list_notifications(principal.user_id, limit=limit)
        return [
            NotificationOut(
                id=row.id,
                kind=row.kind,
                title=row.title,
                body=row.body,
                read_at=row.read_at,
                created_at=row.created_at,
            )
            for row in rows
        ]

    @router.get(
        "/preferences",
        operation_id="notificationsPreferencesStub",
        openapi_extra=AUTHENTICATED,
    )
    async def preferences_stub(principal: CurrentPrincipal) -> dict[str, str]:
        _ = principal
        return {"status": "stub", "detail": "Use /api/v1/settings/me for persisted preferences."}

    return router
