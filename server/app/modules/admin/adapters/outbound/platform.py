from __future__ import annotations

from sqlalchemy import func, select

from app.core.db import Database
from app.core.db.tables import DeadLetterRow, OutboxRow


async def platform_counters(db: Database) -> dict[str, int]:
    """Outbox backlog and dead letters for the admin overview and health pages."""
    async with db.session() as session:
        pending = await session.execute(
            select(func.count()).select_from(OutboxRow).where(OutboxRow.status == "pending")
        )
        dead_events = await session.execute(
            select(func.count()).select_from(OutboxRow).where(OutboxRow.status == "dead")
        )
        dead_jobs = await session.execute(select(func.count()).select_from(DeadLetterRow))
        return {
            "outbox_pending": int(pending.scalar_one()),
            "outbox_dead": int(dead_events.scalar_one()),
            "dead_letters": int(dead_jobs.scalar_one()),
        }
