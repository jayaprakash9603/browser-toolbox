"""Collection resource descriptors: the allowlist of what clients may filter, sort and select.

Framework-free so application layers can accept a `CollectionQuery` and return a `PageResult`;
the SQL translation lives in `app.core.query.sql`."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Literal


class Op(StrEnum):
    EQ = "eq"
    NE = "ne"
    IN = "in"
    NIN = "nin"
    GT = "gt"
    GTE = "gte"
    LT = "lt"
    LTE = "lte"
    PREFIX = "prefix"
    IS_NULL = "is_null"


FieldKind = Literal["string", "enum", "id", "datetime", "date", "int", "number", "bool"]

_RANGE = frozenset({Op.EQ, Op.GT, Op.GTE, Op.LT, Op.LTE})
DEFAULT_OPS: dict[str, frozenset[Op]] = {
    "string": frozenset({Op.EQ, Op.NE, Op.IN, Op.NIN, Op.PREFIX}),
    "enum": frozenset({Op.EQ, Op.NE, Op.IN, Op.NIN}),
    "id": frozenset({Op.EQ, Op.IN}),
    "datetime": _RANGE,
    "date": _RANGE,
    "int": _RANGE | {Op.NE, Op.IN},
    "number": _RANGE,
    "bool": frozenset({Op.EQ}),
}


@dataclass(frozen=True, slots=True)
class FieldSpec:
    name: str
    kind: FieldKind
    ops: frozenset[Op] | None = None
    sortable: bool = False
    filterable: bool = True
    selectable: bool = True
    nullable: bool = False
    values: tuple[str, ...] = ()
    description: str = ""

    def __post_init__(self) -> None:
        if self.sortable and self.nullable:
            raise ValueError(f"{self.name}: sortable fields must be non-null (keyset pagination)")
        if self.kind == "enum" and not self.values:
            raise ValueError(f"{self.name}: enum fields list their values")

    @property
    def allowed_ops(self) -> frozenset[Op]:
        if not self.filterable:
            return frozenset()
        ops = self.ops if self.ops is not None else DEFAULT_OPS[self.kind]
        return ops | {Op.IS_NULL} if self.nullable else ops


@dataclass(frozen=True, slots=True)
class Resource:
    name: str
    fields: tuple[FieldSpec, ...]
    default_sort: tuple[str, ...] = ("-created_at",)
    default_limit: int = 25
    max_limit: int = 100
    max_filters: int = 10
    max_in_values: int = 50
    max_sort_fields: int = 3
    # Free-text `q` parameter (the adapter decides how to search).
    searchable: bool = False
    by_name: dict[str, FieldSpec] = field(init=False, repr=False, compare=False)

    def __post_init__(self) -> None:
        names = [spec.name for spec in self.fields]
        if len(names) != len(set(names)):
            raise ValueError(f"{self.name}: duplicate field names")
        if "id" not in names:
            raise ValueError(f"{self.name}: every resource exposes an `id` tie-breaker")
        object.__setattr__(self, "by_name", {spec.name: spec for spec in self.fields})
        for key in self.default_sort:
            spec = self.by_name.get(key.lstrip("-"))
            if spec is None or not spec.sortable:
                raise ValueError(f"{self.name}: default sort {key} is not a sortable field")


@dataclass(frozen=True, slots=True)
class PageResult[T]:
    items: list[T]
    limit: int
    next_cursor: str | None = None
    has_more: bool = False
