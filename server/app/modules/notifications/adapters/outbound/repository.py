from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.notifications.adapters.outbound.models import NotificationRow
from app.modules.notifications.application.ports import NotificationRecord


class SqlNotificationsRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_for_user(self, user_id: str, *, limit: int) -> list[NotificationRecord]:
        stmt = (
            select(NotificationRow)
            .where(NotificationRow.user_id == user_id, NotificationRow.deleted_at.is_(None))
            .order_by(NotificationRow.created_at.desc())
            .limit(limit)
        )
        rows = (await self._session.scalars(stmt)).all()
        return [_row(record) for record in rows]


def _row(row: NotificationRow) -> NotificationRecord:
    return NotificationRecord(
        id=row.id,
        kind=row.kind,
        title=row.title,
        body=row.body,
        read_at=row.read_at,
        created_at=row.created_at,
    )
