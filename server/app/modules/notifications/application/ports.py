from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from app.core.ports import RepoKey


@dataclass(frozen=True, slots=True)
class NotificationRecord:
    id: str
    kind: str
    title: str
    body: str
    read_at: datetime | None
    created_at: datetime


class NotificationsRepository(Protocol):
    async def list_for_user(self, user_id: str, *, limit: int) -> list[NotificationRecord]: ...


NOTIFICATIONS_REPO = RepoKey[NotificationsRepository]("notifications.repository")
