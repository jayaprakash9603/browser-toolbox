from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass

import structlog

from app.core.events.model import DomainEvent

Handler = Callable[[DomainEvent], Awaitable[None]]
log = structlog.get_logger("app.events")


@dataclass(frozen=True, slots=True)
class Subscription:
    pattern: str
    handler: Handler
    owner: str

    def matches(self, name: str) -> bool:
        if self.pattern == "*":
            return True
        if self.pattern.endswith(".*"):
            return name.startswith(self.pattern[:-1])
        return name == self.pattern


class EventBus:
    """In-process fan-out for domain events delivered by the outbox dispatcher. Handlers of
    inactive modules are skipped, and one failing handler never blocks the others."""

    def __init__(self, is_active: Callable[[str], bool] | None = None) -> None:
        self._subscriptions: list[Subscription] = []
        self._is_active = is_active or (lambda _: True)

    def subscribe(self, pattern: str, handler: Handler, *, owner: str) -> None:
        self._subscriptions.append(Subscription(pattern, handler, owner))

    def unsubscribe_owner(self, owner: str) -> None:
        self._subscriptions = [s for s in self._subscriptions if s.owner != owner]

    def handlers_for(self, name: str) -> list[Subscription]:
        return [s for s in self._subscriptions if s.matches(name) and self._is_active(s.owner)]

    async def publish(self, event: DomainEvent) -> list[str]:
        """Returns the owners whose handler failed, so the dispatcher can retry the event."""
        failed: list[str] = []
        for subscription in self.handlers_for(event.name):
            try:
                await subscription.handler(event)
            except Exception:
                failed.append(subscription.owner)
                log.exception(
                    "event_handler_failed",
                    event_name=event.name,
                    event_id=event.id,
                    owner=subscription.owner,
                )
        return failed
