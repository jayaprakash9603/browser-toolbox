from __future__ import annotations

from collections.abc import Callable
from types import TracebackType
from typing import Any, Self, cast

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.exc import StaleDataError

from app.core.db.engine import Database
from app.core.db.tables import OutboxRow
from app.core.events.model import DomainEvent
from app.core.ports import RepoKey, StaleVersion

RepoFactory = Callable[[AsyncSession], Any]


class RepositoryRegistry:
    """Repository factories by port key. Modules register theirs while activating."""

    def __init__(self) -> None:
        self._factories: dict[RepoKey[Any], tuple[str, RepoFactory]] = {}

    def register[T](
        self, key: RepoKey[T], factory: Callable[[AsyncSession], T], *, owner: str
    ) -> None:
        existing = self._factories.get(key)
        if existing is not None and existing[0] != owner:
            raise ValueError(f"repository {key.name} already registered by {existing[0]}")
        self._factories[key] = (owner, factory)

    def unregister_owner(self, owner: str) -> None:
        for key in [key for key, (who, _) in self._factories.items() if who == owner]:
            del self._factories[key]

    def create[T](self, key: RepoKey[T], session: AsyncSession) -> T:
        entry = self._factories.get(key)
        if entry is None:
            raise LookupError(f"no repository registered for {key.name}")
        return cast(T, entry[1](session))


def outbox_row(event: DomainEvent) -> OutboxRow:
    return OutboxRow(
        id=event.id,
        name=event.name,
        user_id=event.user_id,
        payload=dict(event.payload),
        occurred_at=event.occurred_at,
        available_at=event.occurred_at,
    )


class SqlUnitOfWork:
    """One session, one transaction at a time. Collected events land in `event_outbox` inside
    the same commit, so a change and its events are never split."""

    def __init__(
        self,
        db: Database,
        registry: RepositoryRegistry,
        *,
        on_events_committed: Callable[[], None] | None = None,
    ) -> None:
        self._db = db
        self._registry = registry
        self._on_events_committed = on_events_committed
        self._events: list[DomainEvent] = []
        self._repos: dict[RepoKey[Any], Any] = {}
        self._session: AsyncSession | None = None

    @property
    def session(self) -> AsyncSession:
        if self._session is None:
            raise RuntimeError("unit of work used outside `async with`")
        return self._session

    async def __aenter__(self) -> Self:
        self._session = self._db.write_sessions()
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        session = self.session
        try:
            await session.rollback()
        finally:
            await session.close()
            self._session = None
            self._repos.clear()
            self._events.clear()

    def repo[T](self, key: RepoKey[T]) -> T:
        if key not in self._repos:
            self._repos[key] = self._registry.create(key, self.session)
        return cast(T, self._repos[key])

    def collect(self, event: DomainEvent) -> None:
        self._events.append(event)

    async def commit(self) -> None:
        had_events = bool(self._events)
        if self._events:
            self.session.add_all([outbox_row(event) for event in self._events])
            self._events.clear()
        try:
            await self.session.commit()
        except StaleDataError as error:
            await self.session.rollback()
            raise StaleVersion(str(error)) from error
        if had_events and self._on_events_committed is not None:
            self._on_events_committed()
