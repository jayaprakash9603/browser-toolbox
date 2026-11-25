"""Parses `filter[field][op]=value`, `sort=-a,b`, `limit`, `cursor`, `fields` and `q`.

Unknown fields, operators and malformed values are rejected with field-level errors instead of
being ignored, so a typo never silently widens a query."""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from app.core.query.spec import FieldSpec, Op, Resource

_FILTER = re.compile(r"^filter\[([a-z_][a-z0-9_]*)\](?:\[([a-z_]+)\])?$")
MAX_VALUE_LENGTH = 200


@dataclass(frozen=True, slots=True)
class QueryProblem:
    field: str
    message: str


class QueryError(ValueError):
    def __init__(self, problems: list[QueryProblem]) -> None:
        super().__init__("; ".join(f"{p.field}: {p.message}" for p in problems))
        self.problems = problems


@dataclass(frozen=True, slots=True)
class Filter:
    field: str
    op: Op
    value: Any


@dataclass(frozen=True, slots=True)
class SortKey:
    field: str
    descending: bool


@dataclass(frozen=True, slots=True)
class CollectionQuery:
    resource: str
    filters: tuple[Filter, ...]
    sort: tuple[SortKey, ...]
    limit: int
    fields: frozenset[str] | None = None
    cursor: str | None = None
    q: str | None = None

    def fingerprint(self) -> str:
        """Binds cursors to the filters, sort and search they were issued for."""
        material = json.dumps(
            {
                "r": self.resource,
                "f": sorted((f.field, f.op.value, _jsonable(f.value)) for f in self.filters),
                "s": [(key.field, key.descending) for key in self.sort],
                "q": self.q,
            },
            sort_keys=True,
            default=str,
        )
        return hashlib.sha256(material.encode()).hexdigest()[:24]

    def with_filter(self, field: str, op: Op, value: Any) -> CollectionQuery:
        return CollectionQuery(
            self.resource,
            (*self.filters, Filter(field, op, value)),
            self.sort,
            self.limit,
            self.fields,
            self.cursor,
            self.q,
        )


def _jsonable(value: Any) -> Any:
    if isinstance(value, list | tuple):
        return [_jsonable(item) for item in value]
    if isinstance(value, datetime | date):
        return value.isoformat()
    return value


def parse_scalar(spec: FieldSpec, raw: str) -> Any:
    if len(raw) > MAX_VALUE_LENGTH:
        raise ValueError(f"values are limited to {MAX_VALUE_LENGTH} characters")
    match spec.kind:
        case "string" | "id":
            return raw
        case "enum":
            if raw not in spec.values:
                raise ValueError(f"must be one of {', '.join(spec.values)}")
            return raw
        case "int":
            return int(raw)
        case "number":
            return float(raw)
        case "bool":
            if raw not in ("true", "false"):
                raise ValueError("must be true or false")
            return raw == "true"
        case "date":
            return date.fromisoformat(raw)
        case "datetime":
            parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                raise ValueError("datetimes need a timezone (use Z for UTC)")
            return parsed


def _parse_filter(resource: Resource, name: str, op_name: str | None, raw: str) -> Filter:
    spec = resource.by_name.get(name)
    if spec is None or not spec.filterable:
        raise ValueError("unknown or non-filterable field")
    try:
        op = Op(op_name or "eq")
    except ValueError as error:
        raise ValueError(f"unknown operator {op_name}") from error
    if op not in spec.allowed_ops:
        allowed = ", ".join(sorted(o.value for o in spec.allowed_ops))
        raise ValueError(f"operator {op.value} is not allowed here (use {allowed})")
    if op is Op.IS_NULL:
        if raw not in ("true", "false"):
            raise ValueError("is_null takes true or false")
        return Filter(name, op, raw == "true")
    if op in (Op.IN, Op.NIN):
        items = [item for item in raw.split(",") if item != ""]
        if not items:
            raise ValueError("needs at least one value")
        if len(items) > resource.max_in_values:
            raise ValueError(f"at most {resource.max_in_values} values")
        return Filter(name, op, tuple(parse_scalar(spec, item) for item in items))
    return Filter(name, op, parse_scalar(spec, raw))


def _parse_sort(
    resource: Resource, raw: str | None, problems: list[QueryProblem]
) -> tuple[SortKey, ...]:
    tokens = [token.strip() for token in (raw.split(",") if raw else resource.default_sort)]
    keys: list[SortKey] = []
    seen: set[str] = set()
    for token in tokens:
        if not token:
            continue
        name = token.lstrip("-")
        spec = resource.by_name.get(name)
        if spec is None or not spec.sortable:
            problems.append(QueryProblem("sort", f"{name} is not sortable"))
            continue
        if name in seen:
            continue
        seen.add(name)
        keys.append(SortKey(name, token.startswith("-")))
    if len(keys) > resource.max_sort_fields:
        problems.append(QueryProblem("sort", f"at most {resource.max_sort_fields} sort fields"))
    if "id" not in seen:
        keys.append(SortKey("id", keys[-1].descending if keys else True))
    return tuple(keys)


def parse_query(resource: Resource, params: Iterable[tuple[str, str]]) -> CollectionQuery:
    problems: list[QueryProblem] = []
    filters: list[Filter] = []
    limit = resource.default_limit
    sort_raw: str | None = None
    fields: frozenset[str] | None = None
    cursor: str | None = None
    q: str | None = None

    for key, raw in params:
        match = _FILTER.match(key)
        if match:
            try:
                filters.append(_parse_filter(resource, match.group(1), match.group(2), raw))
            except ValueError as error:
                problems.append(QueryProblem(key, str(error)))
            continue
        if key == "limit":
            if not raw.isdigit() or not 1 <= int(raw) <= resource.max_limit:
                problems.append(QueryProblem("limit", f"must be 1-{resource.max_limit}"))
            else:
                limit = int(raw)
        elif key == "sort":
            sort_raw = raw
        elif key == "cursor":
            cursor = raw or None
        elif key == "q":
            if not resource.searchable:
                problems.append(QueryProblem("q", "search is not supported here"))
            elif len(raw) > MAX_VALUE_LENGTH:
                problems.append(QueryProblem("q", f"at most {MAX_VALUE_LENGTH} characters"))
            else:
                q = raw.strip() or None
        elif key == "fields":
            requested = {name.strip() for name in raw.split(",") if name.strip()}
            unknown = sorted(
                name
                for name in requested
                if name not in resource.by_name or not resource.by_name[name].selectable
            )
            if unknown:
                problems.append(QueryProblem("fields", f"unknown fields: {', '.join(unknown)}"))
            fields = frozenset(requested | {"id"})
        elif key.startswith("filter"):
            problems.append(QueryProblem(key, "use filter[field] or filter[field][op]"))

    if len(filters) > resource.max_filters:
        problems.append(QueryProblem("filter", f"at most {resource.max_filters} filters"))
    sort = _parse_sort(resource, sort_raw, problems)
    if problems:
        raise QueryError(problems)
    return CollectionQuery(resource.name, tuple(filters), sort, limit, fields, cursor, q)
