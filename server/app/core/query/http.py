"""FastAPI glue: the `{data, page}` envelope, the query dependency and generated OpenAPI docs."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from fastapi import Request
from pydantic import BaseModel

from app.core.http.problems import FieldError, ProblemError
from app.core.query.parse import CollectionQuery, QueryError, parse_query
from app.core.query.spec import PageResult, Resource


class PageInfo(BaseModel):
    limit: int
    next_cursor: str | None = None
    has_more: bool = False


class Page[T](BaseModel):
    data: list[T]
    page: PageInfo

    @classmethod
    def of[M](cls, result: PageResult[M], convert: Callable[[M], T]) -> Page[T]:
        return cls(
            data=[convert(item) for item in result.items],
            page=PageInfo(
                limit=result.limit, next_cursor=result.next_cursor, has_more=result.has_more
            ),
        )


def invalid_query(error: QueryError) -> ProblemError:
    return ProblemError(
        400,
        "query.invalid",
        "Invalid query",
        "Some query parameters are not supported.",
        errors=[FieldError(field=p.field, message=p.message) for p in error.problems],
    )


def collection(resource: Resource) -> Callable[[Request], CollectionQuery]:
    def dependency(request: Request) -> CollectionQuery:
        try:
            return parse_query(resource, request.query_params.multi_items())
        except QueryError as error:
            raise invalid_query(error) from error

    return dependency


def collection_docs(resource: Resource, **extra: Any) -> dict[str, Any]:
    """`openapi_extra` for a list route: documents every allowed filter/sort/field parameter."""
    parameters: list[dict[str, Any]] = [
        {
            "name": "limit",
            "in": "query",
            "schema": {
                "type": "integer",
                "minimum": 1,
                "maximum": resource.max_limit,
                "default": resource.default_limit,
            },
        },
        {
            "name": "cursor",
            "in": "query",
            "schema": {"type": "string"},
            "description": "Opaque; from page.next_cursor.",
        },
        {
            "name": "sort",
            "in": "query",
            "schema": {"type": "string", "default": ",".join(resource.default_sort)},
            "description": "Comma-separated; prefix with - for descending. Sortable: "
            + ", ".join(spec.name for spec in resource.fields if spec.sortable),
        },
        {
            "name": "fields",
            "in": "query",
            "schema": {"type": "string"},
            "description": "Sparse fieldset: "
            + ", ".join(spec.name for spec in resource.fields if spec.selectable),
        },
    ]
    if resource.searchable:
        parameters.append(
            {"name": "q", "in": "query", "schema": {"type": "string", "maxLength": 200}}
        )
    for spec in resource.fields:
        for op in sorted(spec.allowed_ops, key=lambda o: o.value):
            schema: dict[str, Any] = {"type": "string"}
            if spec.kind == "enum":
                schema = (
                    {"type": "string", "enum": list(spec.values)}
                    if op.value not in ("in", "nin")
                    else schema
                )
            parameters.append(
                {
                    "name": f"filter[{spec.name}][{op.value}]",
                    "in": "query",
                    "required": False,
                    "schema": schema,
                    "description": spec.description or f"{spec.kind} {op.value}",
                }
            )
    docs: dict[str, Any] = {
        "parameters": parameters,
        "x-bt-collection": {
            "resource": resource.name,
            "max_limit": resource.max_limit,
            "fields": {
                spec.name: {
                    "kind": spec.kind,
                    "ops": sorted(o.value for o in spec.allowed_ops),
                    "sortable": spec.sortable,
                }
                for spec in resource.fields
            },
        },
    }
    docs.update(extra)
    return docs
