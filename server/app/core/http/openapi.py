from __future__ import annotations

from typing import Any

from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

from app.core.http.access import ACCESS_KEY, DEFAULT_ACCESS

_PROBLEM = {
    "description": "Problem details (RFC 7807)",
    "content": {"application/problem+json": {"schema": {"$ref": "#/components/schemas/Problem"}}},
}


def install_openapi(app: FastAPI) -> None:
    """Adds bearer auth, the Problem schema and default error responses to every operation.
    The schema is rebuilt whenever modules are enabled or disabled (`openapi_schema = None`)."""

    def custom() -> dict[str, Any]:
        if app.openapi_schema:
            return app.openapi_schema
        schema = get_openapi(
            title=app.title,
            version=app.version,
            routes=app.routes,
            description="Browser Toolbox backend. Errors are application/problem+json.",
        )
        components = schema.setdefault("components", {})
        components.setdefault("securitySchemes", {})["bearer"] = {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT",
        }
        from app.core.http.problems import Problem

        problem_schema = Problem.model_json_schema(ref_template="#/components/schemas/{model}")
        nested = problem_schema.pop("$defs", {})
        schemas = components.setdefault("schemas", {})
        schemas.update(nested)
        schemas["Problem"] = problem_schema
        for path_item in schema.get("paths", {}).values():
            for operation in path_item.values():
                if not isinstance(operation, dict):
                    continue
                access = operation.get(ACCESS_KEY, DEFAULT_ACCESS)
                if access != "public":
                    operation["security"] = [{"bearer": []}]
                responses = operation.setdefault("responses", {})
                responses.pop("422", None)
                responses.setdefault("default", _PROBLEM)
        app.openapi_schema = schema
        return schema

    app.openapi = custom  # type: ignore[method-assign]
