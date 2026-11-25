"""Framework-free contracts that module application layers depend on.

Application code receives a `UowFactory`, opens a unit of work, asks it for repositories by key
and commits. The SQLAlchemy implementation lives in `app.core.db`; tests use in-memory fakes."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from types import TracebackType
from typing import Protocol, Self

from app.core.events.model import DomainEvent


@dataclass(frozen=True, slots=True)
class RepoKey[T]:
    """Names a repository port. Modules register a factory for each key they own."""

    name: str


class UnitOfWork(Protocol):
    async def __aenter__(self) -> Self: ...

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None: ...

    def repo[T](self, key: RepoKey[T]) -> T: ...

    def collect(self, event: DomainEvent) -> None:
        """Queues an event; it is written to the outbox in the same transaction on commit."""
        ...

    async def commit(self) -> None: ...


UowFactory = Callable[[], UnitOfWork]


class StaleVersion(RuntimeError):
    """The row changed since the caller read it (optimistic locking / If-Match)."""


class NotFound(LookupError):
    """The entity does not exist, is deleted, or belongs to someone else (never distinguished)."""
