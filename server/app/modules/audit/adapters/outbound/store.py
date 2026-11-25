from __future__ import annotations

from sqlalchemy import select

from app.core.db import Database
from app.core.http.context import current_request_id
from app.core.query import CollectionQuery, CursorCodec, PageResult
from app.core.query.sql import SqlBinding, paginate
from app.core.security.redaction import SecretScanner
from app.modules.audit.adapters.outbound.models import AuditLogRow
from app.modules.audit.api import AUDIT_RESOURCE, AuditEntry, AuditRecord

BINDING = SqlBinding(
    AUDIT_RESOURCE,
    {
        "id": AuditLogRow.id,
        "action": AuditLogRow.action,
        "actor_id": AuditLogRow.actor_id,
        "actor_type": AuditLogRow.actor_type,
        "target_type": AuditLogRow.target_type,
        "target_id": AuditLogRow.target_id,
        "outcome": AuditLogRow.outcome,
        "created_at": AuditLogRow.created_at,
    },
)


def _entry(row: AuditLogRow) -> AuditEntry:
    return AuditEntry(
        id=row.id,
        action=row.action,
        actor_id=row.actor_id,
        actor_type=row.actor_type,  # type: ignore[arg-type]
        target_type=row.target_type,
        target_id=row.target_id,
        outcome=row.outcome,  # type: ignore[arg-type]
        changed_keys=tuple(row.changed_keys or ()),
        metadata=dict(row.meta or {}),
        request_id=row.request_id,
        created_at=row.created_at,
    )


class SqlAuditLog:
    def __init__(self, db: Database, cursors: CursorCodec, scanner: SecretScanner) -> None:
        self._db = db
        self._cursors = cursors
        self._scanner = scanner

    async def record(self, record: AuditRecord) -> None:
        metadata = self._scanner.redact_value(dict(record.metadata))
        async with self._db.transaction() as session:
            session.add(
                AuditLogRow(
                    action=record.action,
                    actor_id=record.actor_id,
                    actor_type=record.actor_type,
                    target_type=record.target_type,
                    target_id=record.target_id,
                    outcome=record.outcome,
                    changed_keys=list(record.changed_keys),
                    meta=metadata,
                    request_id=current_request_id(),
                    ip_fingerprint=record.ip_fingerprint,
                )
            )

    async def query(self, query: CollectionQuery, *, principal: str) -> PageResult[AuditEntry]:
        async with self._db.session() as session:
            page = await paginate(
                session,
                select(AuditLogRow),
                BINDING,
                query,
                principal=principal,
                cursors=self._cursors,
            )
        return PageResult(
            items=[_entry(row) for row in page.items],
            limit=page.limit,
            next_cursor=page.next_cursor,
            has_more=page.has_more,
        )
