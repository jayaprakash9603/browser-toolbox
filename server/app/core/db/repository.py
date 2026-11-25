"""Helpers for user-scoped SQLAlchemy repositories.

Every query for user-owned rows starts from `owned(...)`, so a repository cannot forget the
`user_id` predicate or return soft-deleted rows. Cross-user lookups return "not found"."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

from sqlalchemy import Select, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import utcnow


def owned[M](model: type[M], user_id: str, *, include_deleted: bool = False) -> Select[M]:
    column: Any = model
    statement = select(model).where(column.user_id == user_id)
    if not include_deleted and hasattr(model, "deleted_at"):
        statement = statement.where(column.deleted_at.is_(None))
    return statement


async def get_owned[M](
    session: AsyncSession, model: type[M], user_id: str, entity_id: str
) -> M | None:
    column: Any = model
    result = await session.execute(owned(model, user_id).where(column.id == entity_id))
    return result.scalar_one_or_none()


async def get_many_owned[M](
    session: AsyncSession, model: type[M], user_id: str, ids: Sequence[str]
) -> list[M]:
    if not ids:
        return []
    column: Any = model
    result = await session.execute(owned(model, user_id).where(column.id.in_(list(ids))))
    return list(result.scalars())


async def count_owned[M](session: AsyncSession, model: type[M], user_id: str) -> int:
    subquery = owned(model, user_id).subquery()
    result = await session.execute(select(func.count()).select_from(subquery))
    return int(result.scalar_one())


def soft_delete(entity: Any) -> None:
    entity.deleted_at = utcnow()


def is_unique_violation(error: IntegrityError) -> bool:
    message = str(error.orig).lower()
    return "unique" in message or "duplicate" in message
