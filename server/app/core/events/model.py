"""Framework-free event types shared by the bus, the outbox and module application layers."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from app.core.clock import utcnow
from app.core.ids import new_id


@dataclass(frozen=True, slots=True)
class DomainEvent:
    """Something that happened, named `<module>.<entity>.<verb>` (e.g. `auth.user.registered`).
    Payloads hold ids and small facts, never raw content or secrets."""

    name: str
    payload: Mapping[str, Any] = field(default_factory=dict)
    user_id: str | None = None
    id: str = field(default_factory=new_id)
    occurred_at: datetime = field(default_factory=utcnow)
