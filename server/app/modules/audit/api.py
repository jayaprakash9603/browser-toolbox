"""Public contract of the audit module: record and query security-relevant actions."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal, Protocol

from app.core.container import ServiceKey
from app.core.query import CollectionQuery, FieldSpec, PageResult, Resource

ActorType = Literal["user", "admin", "system", "cli"]
Outcome = Literal["success", "denied", "failed"]


@dataclass(frozen=True, slots=True)
class AuditEntry:
    id: str
    action: str
    actor_id: str | None
    actor_type: ActorType
    target_type: str | None
    target_id: str | None
    outcome: Outcome
    changed_keys: tuple[str, ...]
    metadata: Mapping[str, Any]
    request_id: str | None
    created_at: datetime


@dataclass(frozen=True, slots=True)
class AuditRecord:
    """What callers record. Metadata holds ids and key names, never values of secrets."""

    action: str
    actor_id: str | None = None
    actor_type: ActorType = "user"
    target_type: str | None = None
    target_id: str | None = None
    outcome: Outcome = "success"
    changed_keys: Sequence[str] = ()
    metadata: Mapping[str, Any] = field(default_factory=dict)
    ip_fingerprint: str | None = None


class AuditLog(Protocol):
    async def record(self, record: AuditRecord) -> None:
        """Written in its own transaction so denied and failed attempts are kept too."""
        ...

    async def query(self, query: CollectionQuery, *, principal: str) -> PageResult[AuditEntry]: ...


AUDIT = ServiceKey[AuditLog]("audit.log")

AUDIT_RESOURCE = Resource(
    name="audit_logs",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("action", "string", sortable=True),
        FieldSpec("actor_id", "id", nullable=True),
        FieldSpec("actor_type", "enum", values=("user", "admin", "system", "cli")),
        FieldSpec("target_type", "string", nullable=True),
        FieldSpec("target_id", "id", nullable=True),
        FieldSpec("outcome", "enum", values=("success", "denied", "failed")),
        FieldSpec("created_at", "datetime", sortable=True),
    ),
    default_sort=("-created_at",),
    max_limit=200,
)
