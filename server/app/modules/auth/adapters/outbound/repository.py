from __future__ import annotations

from collections.abc import Mapping
from datetime import datetime
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.auth.adapters.outbound.models import (
    IdentityRow,
    OneTimeTokenRow,
    RefreshTokenRow,
    SessionRow,
)
from app.modules.auth.domain.tokens import OneTimeToken, Purpose, RefreshRecord, SessionRecord


def _session(row: SessionRow) -> SessionRecord:
    return SessionRecord(
        id=row.id,
        user_id=row.user_id,
        remember=row.remember,
        created_at=row.created_at,
        last_seen_at=row.last_seen_at,
        expires_at=row.expires_at,
        revoked_at=row.revoked_at,
        revoke_reason=row.revoke_reason,
        user_agent=row.user_agent,
    )


def _token(row: OneTimeTokenRow) -> OneTimeToken:
    return OneTimeToken(
        id=row.id,
        purpose=row.purpose,  # type: ignore[arg-type]
        user_id=row.user_id,
        expires_at=row.expires_at,
        consumed_at=row.consumed_at,
        created_at=row.created_at,
    )


def _rowcount(result: object) -> int:
    return int(getattr(result, "rowcount", 0) or 0)


class SqlSessionRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(
        self,
        *,
        user_id: str,
        remember: bool,
        expires_at: datetime,
        ip_fingerprint: str | None,
        user_agent: str | None,
    ) -> SessionRecord:
        row = SessionRow(
            user_id=user_id,
            remember=remember,
            expires_at=expires_at,
            ip_fingerprint=ip_fingerprint,
            user_agent=user_agent,
        )
        self._session.add(row)
        await self._session.flush()
        return _session(row)

    async def get(self, session_id: str) -> SessionRecord | None:
        row = await self._session.get(SessionRow, session_id)
        return None if row is None else _session(row)

    async def touch(self, session_id: str, at: datetime) -> None:
        await self._session.execute(
            update(SessionRow).where(SessionRow.id == session_id).values(last_seen_at=at)
        )

    async def revoke(self, session_id: str, *, at: datetime, reason: str) -> None:
        await self._session.execute(
            update(SessionRow)
            .where(SessionRow.id == session_id, SessionRow.revoked_at.is_(None))
            .values(revoked_at=at, revoke_reason=reason)
        )

    async def revoke_all(
        self, user_id: str, *, at: datetime, reason: str, keep: str | None = None
    ) -> list[str]:
        statement = select(SessionRow.id).where(
            SessionRow.user_id == user_id, SessionRow.revoked_at.is_(None)
        )
        if keep is not None:
            statement = statement.where(SessionRow.id != keep)
        ids = list((await self._session.execute(statement)).scalars())
        if ids:
            await self._session.execute(
                update(SessionRow)
                .where(SessionRow.id.in_(ids))
                .values(revoked_at=at, revoke_reason=reason)
            )
        return ids

    async def list_active(self, user_id: str, now: datetime) -> list[SessionRecord]:
        rows = (
            await self._session.execute(
                select(SessionRow)
                .where(
                    SessionRow.user_id == user_id,
                    SessionRow.revoked_at.is_(None),
                    SessionRow.expires_at > now,
                )
                .order_by(SessionRow.last_seen_at.desc())
            )
        ).scalars()
        return [_session(row) for row in rows]


class SqlRefreshTokenRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def add(
        self, *, session_id: str, token_hash: str, parent_id: str | None, expires_at: datetime
    ) -> str:
        row = RefreshTokenRow(
            session_id=session_id,
            token_hash=token_hash,
            parent_id=parent_id,
            expires_at=expires_at,
        )
        self._session.add(row)
        await self._session.flush()
        return row.id

    async def by_hash(self, token_hash: str) -> RefreshRecord | None:
        row = (
            await self._session.execute(
                select(RefreshTokenRow).where(RefreshTokenRow.token_hash == token_hash)
            )
        ).scalar_one_or_none()
        if row is None:
            return None
        return RefreshRecord(
            id=row.id,
            session_id=row.session_id,
            expires_at=row.expires_at,
            used_at=row.used_at,
            revoked_at=row.revoked_at,
        )

    async def mark_used(self, token_id: str, at: datetime) -> bool:
        result = await self._session.execute(
            update(RefreshTokenRow)
            .where(RefreshTokenRow.id == token_id, RefreshTokenRow.used_at.is_(None))
            .values(used_at=at)
        )
        return _rowcount(result) == 1

    async def revoke_sessions(self, session_ids: list[str], at: datetime) -> None:
        if not session_ids:
            return
        await self._session.execute(
            update(RefreshTokenRow)
            .where(
                RefreshTokenRow.session_id.in_(session_ids), RefreshTokenRow.revoked_at.is_(None)
            )
            .values(revoked_at=at)
        )


class SqlOneTimeTokenRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def add(
        self,
        *,
        purpose: Purpose,
        user_id: str,
        token_hash: str,
        expires_at: datetime,
        meta: Mapping[str, Any] | None = None,
    ) -> str:
        row = OneTimeTokenRow(
            purpose=purpose,
            user_id=user_id,
            token_hash=token_hash,
            expires_at=expires_at,
            details=dict(meta) if meta else None,
        )
        self._session.add(row)
        await self._session.flush()
        return row.id

    async def by_hash(self, purpose: Purpose, token_hash: str) -> OneTimeToken | None:
        row = (
            await self._session.execute(
                select(OneTimeTokenRow).where(
                    OneTimeTokenRow.purpose == purpose, OneTimeTokenRow.token_hash == token_hash
                )
            )
        ).scalar_one_or_none()
        return None if row is None else _token(row)

    async def consume(self, token_id: str, at: datetime) -> bool:
        result = await self._session.execute(
            update(OneTimeTokenRow)
            .where(OneTimeTokenRow.id == token_id, OneTimeTokenRow.consumed_at.is_(None))
            .values(consumed_at=at)
        )
        return _rowcount(result) == 1

    async def invalidate(self, user_id: str, purpose: Purpose, at: datetime) -> None:
        await self._session.execute(
            update(OneTimeTokenRow)
            .where(
                OneTimeTokenRow.user_id == user_id,
                OneTimeTokenRow.purpose == purpose,
                OneTimeTokenRow.consumed_at.is_(None),
                OneTimeTokenRow.expires_at > at,
            )
            .values(expires_at=at)
        )

    async def latest(self, user_id: str, purpose: Purpose) -> tuple[OneTimeToken, str] | None:
        row = (
            await self._session.execute(
                select(OneTimeTokenRow)
                .where(OneTimeTokenRow.user_id == user_id, OneTimeTokenRow.purpose == purpose)
                .order_by(OneTimeTokenRow.created_at.desc(), OneTimeTokenRow.id.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        return None if row is None else (_token(row), row.token_hash)

    async def count_since(self, user_id: str, purpose: Purpose, since: datetime) -> int:
        result = await self._session.execute(
            select(func.count())
            .select_from(OneTimeTokenRow)
            .where(
                OneTimeTokenRow.user_id == user_id,
                OneTimeTokenRow.purpose == purpose,
                OneTimeTokenRow.created_at >= since,
            )
        )
        return int(result.scalar_one())


class SqlIdentityRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def find(self, provider: str, subject: str) -> str | None:
        return (
            await self._session.execute(
                select(IdentityRow.user_id).where(
                    IdentityRow.provider == provider, IdentityRow.subject == subject
                )
            )
        ).scalar_one_or_none()

    async def link(self, provider: str, subject: str, user_id: str) -> None:
        try:
            async with self._session.begin_nested():
                self._session.add(IdentityRow(provider=provider, subject=subject, user_id=user_id))
                await self._session.flush()
        except IntegrityError:
            return

    async def providers_for(self, user_id: str) -> list[str]:
        rows = await self._session.execute(
            select(IdentityRow.provider).where(IdentityRow.user_id == user_id)
        )
        return [provider for (provider,) in rows]
