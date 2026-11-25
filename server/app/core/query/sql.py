"""SQLAlchemy translation of a `CollectionQuery` with keyset pagination."""

from __future__ import annotations

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

from sqlalchemy import ColumnElement, Select, and_, false, or_, true
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.query.cursor import CursorCodec
from app.core.query.parse import CollectionQuery, Filter, SortKey
from app.core.query.spec import Op, PageResult, Resource


@dataclass(frozen=True, slots=True)
class SqlBinding:
    resource: Resource
    columns: Mapping[str, Any]
    # Builds the predicate for `q` when the resource is searchable.
    search: Callable[[str], ColumnElement[bool]] | None = None

    def column(self, name: str) -> Any:
        try:
            return self.columns[name]
        except KeyError as error:
            raise LookupError(f"{self.resource.name}: no column bound for {name}") from error


def _predicate(binding: SqlBinding, item: Filter) -> ColumnElement[bool]:
    column = binding.column(item.field)
    value = item.value
    match item.op:
        case Op.EQ:
            return column == value  # type: ignore[no-any-return]
        case Op.NE:
            return column != value  # type: ignore[no-any-return]
        case Op.IN:
            return column.in_(list(value))  # type: ignore[no-any-return]
        case Op.NIN:
            return column.not_in(list(value))  # type: ignore[no-any-return]
        case Op.GT:
            return column > value  # type: ignore[no-any-return]
        case Op.GTE:
            return column >= value  # type: ignore[no-any-return]
        case Op.LT:
            return column < value  # type: ignore[no-any-return]
        case Op.LTE:
            return column <= value  # type: ignore[no-any-return]
        case Op.PREFIX:
            escaped = str(value).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            return column.like(f"{escaped}%", escape="\\")  # type: ignore[no-any-return]
        case Op.IS_NULL:
            return column.is_(None) if value else column.is_not(None)  # type: ignore[no-any-return]


def apply_filters(
    statement: Select[Any], binding: SqlBinding, query: CollectionQuery
) -> Select[Any]:
    for item in query.filters:
        statement = statement.where(_predicate(binding, item))
    if query.q and binding.search is not None:
        statement = statement.where(binding.search(query.q))
    return statement


def keyset_after(
    binding: SqlBinding, sort: tuple[SortKey, ...], values: list[Any]
) -> ColumnElement[bool]:
    """Rows strictly after `values` in `sort` order: (a > x) OR (a = x AND b > y) OR ..."""
    clauses: list[ColumnElement[bool]] = []
    for index, key in enumerate(sort):
        column = binding.column(key.field)
        equal = [binding.column(prior.field) == values[i] for i, prior in enumerate(sort[:index])]
        step = column < values[index] if key.descending else column > values[index]
        clauses.append(and_(true(), *equal, step))
    return or_(false(), *clauses)


def apply_order(
    statement: Select[Any], binding: SqlBinding, sort: tuple[SortKey, ...]
) -> Select[Any]:
    return statement.order_by(
        *(
            binding.column(key.field).desc() if key.descending else binding.column(key.field).asc()
            for key in sort
        )
    )


async def paginate[M](
    session: AsyncSession,
    statement: Select[M],
    binding: SqlBinding,
    query: CollectionQuery,
    *,
    principal: str,
    cursors: CursorCodec,
    value_of: Callable[[M, str], Any] | None = None,
) -> PageResult[M]:
    """`statement` must already be scoped to the caller (see `app.core.db.owned`)."""
    statement = apply_filters(statement, binding, query)
    if query.cursor:
        values = cursors.decode(query.cursor, query, binding.resource, principal=principal)
        statement = statement.where(keyset_after(binding, query.sort, values))
    statement = apply_order(statement, binding, query.sort).limit(query.limit + 1)
    rows: list[M] = list((await session.execute(statement)).scalars())
    has_more = len(rows) > query.limit
    rows = rows[: query.limit]
    next_cursor = None
    if has_more and rows:
        read = value_of or (lambda row, name: getattr(row, name))
        next_cursor = cursors.encode(
            query, principal=principal, values=[read(rows[-1], key.field) for key in query.sort]
        )
    return PageResult(items=rows, limit=query.limit, next_cursor=next_cursor, has_more=has_more)
