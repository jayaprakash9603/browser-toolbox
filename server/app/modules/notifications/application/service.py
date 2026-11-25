from __future__ import annotations

from app.core.ports import UowFactory
from app.modules.notifications.application.ports import NOTIFICATIONS_REPO, NotificationRecord


class NotificationsService:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def list_notifications(
        self, user_id: str, *, limit: int = 50
    ) -> list[NotificationRecord]:
        async with self._uow() as work:
            rows = await work.repo(NOTIFICATIONS_REPO).list_for_user(user_id, limit=limit)
            await work.commit()
            return rows
