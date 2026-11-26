from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

import structlog
from sqlalchemy import delete, select

from app.core.clock import utcnow
from app.core.db.engine import Database
from app.core.db.tables import DeadLetterRow, OutboxRow
from app.core.events.bus import EventBus
from app.core.events.model import DomainEvent

log = structlog.get_logger("app.outbox")
MAX_ATTEMPTS = 8


def backoff(attempts: int) -> timedelta:
    return timedelta(seconds=min(2**attempts, 900))


async def purge_dispatched(db: Database, *, older_than: timedelta) -> int:
    """Delivered events are only kept for a short debugging window."""
    async with db.transaction() as session:
        result = await session.execute(
            delete(OutboxRow).where(
                OutboxRow.status == "done", OutboxRow.dispatched_at < utcnow() - older_than
            )
        )
    return int(getattr(result, "rowcount", 0) or 0)


class OutboxDispatcher:
    """Delivers committed events to bus handlers at least once. Handlers must be idempotent.
    MySQL uses SKIP LOCKED so several workers can drain the outbox without double delivery."""

    def __init__(self, db: Database, bus: EventBus, *, batch_size: int = 100) -> None:
        self._db = db
        self._bus = bus
        self._batch_size = batch_size
        self._wake = asyncio.Event()

    def kick(self) -> None:
        self._wake.set()

    async def run_once(self) -> int:
        now = utcnow()
        if self._db.dialect == "mysql":
            async with self._db.transaction() as session:
                statement = (
                    select(OutboxRow)
                    .where(OutboxRow.status == "pending", OutboxRow.available_at <= now)
                    .order_by(OutboxRow.available_at, OutboxRow.id)
                    .limit(self._batch_size)
                    .with_for_update(skip_locked=True)
                )
                rows = list((await session.execute(statement)).scalars())
                for row in rows:
                    event = DomainEvent(
                        name=row.name,
                        payload=row.payload,
                        user_id=row.user_id,
                        id=row.id,
                        occurred_at=row.occurred_at,
                    )
                    failed = await self._bus.publish(event)
                    self._apply_result(session, row, failed)
                return len(rows)

        # SQLite uses a database-wide write lock for BEGIN IMMEDIATE; release the read
        # transaction before invoking bus handlers so handlers may safely open UoWs.
        async with self._db.session() as read_session:
            statement = (
                select(OutboxRow)
                .where(OutboxRow.status == "pending", OutboxRow.available_at <= now)
                .order_by(OutboxRow.available_at, OutboxRow.id)
                .limit(self._batch_size)
            )
            pending = [
                DomainEvent(
                    name=row.name,
                    payload=row.payload,
                    user_id=row.user_id,
                    id=row.id,
                    occurred_at=row.occurred_at,
                )
                for row in (await read_session.execute(statement)).scalars()
            ]
        if not pending:
            return 0

        outcomes: list[tuple[str, list[str]]] = []
        for event in pending:
            failed = await self._bus.publish(event)
            outcomes.append((event.id, failed))

        async with self._db.transaction() as write_session:
            for event_id, failed in outcomes:
                outbox_row = await write_session.get(OutboxRow, event_id)
                if outbox_row is not None and outbox_row.status == "pending":
                    self._apply_result(write_session, outbox_row, failed)
        return len(pending)

    def _apply_result(self, session: Any, row: OutboxRow, failed: list[str]) -> None:
        row.attempts += 1
        if not failed:
            row.status = "done"
            row.dispatched_at = utcnow()
            return
        row.last_error = f"handlers failed: {', '.join(sorted(set(failed)))}"[:500]
        if row.attempts >= MAX_ATTEMPTS:
            row.status = "dead"
            session.add(
                DeadLetterRow(
                    kind="event",
                    name=row.name,
                    payload={"event_id": row.id, "owners": sorted(set(failed))},
                    error=row.last_error,
                    attempts=row.attempts,
                )
            )
            log.error("event_dead_lettered", event_name=row.name, event_id=row.id)
        else:
            row.available_at = utcnow() + backoff(row.attempts)

    async def run_forever(self, stop: asyncio.Event, poll_s: float) -> None:
        while not stop.is_set():
            try:
                processed = await self.run_once()
            except Exception:
                log.exception("outbox_dispatch_failed")
                processed = 0
            if processed:
                continue
            self._wake.clear()
            waiters = [asyncio.create_task(self._wake.wait()), asyncio.create_task(stop.wait())]
            _, pending = await asyncio.wait(
                waiters, timeout=poll_s, return_when=asyncio.FIRST_COMPLETED
            )
            for task in pending:
                task.cancel()
