from __future__ import annotations

from typing import cast

from fastapi import FastAPI

from tests.support import client

# OpenAPI-visible public routes (reviewed).
# Hosted auth pages are public too but omitted from schema.
_EXPECTED_PUBLIC = frozenset(
    {
        ("GET", "/api/v1/events/stream"),
        ("GET", "/api/v1/meta/health"),
        ("GET", "/api/v1/meta/ready"),
        ("GET", "/api/v1/meta/version"),
        ("GET", "/api/v1/meta/capabilities"),
        ("GET", "/api/v1/auth/config"),
        ("POST", "/api/v1/auth/register"),
        ("POST", "/api/v1/auth/login"),
        ("POST", "/api/v1/auth/refresh"),
        ("POST", "/api/v1/auth/logout"),
        ("POST", "/api/v1/auth/email/verify"),
        ("POST", "/api/v1/auth/password/forgot"),
        ("POST", "/api/v1/auth/password/reset/validate"),
        ("POST", "/api/v1/auth/password/reset"),
        ("POST", "/api/v1/auth/oauth/google"),
    }
)


def _collect_public(app: FastAPI) -> frozenset[tuple[str, str]]:
    seen: set[tuple[str, str]] = set()
    for path, methods in app.openapi()["paths"].items():
        for method, operation in methods.items():
            if method == "parameters":
                continue
            if operation.get("x-bt-access") != "public":
                continue
            seen.add((method.upper(), path))
    return frozenset(seen)


def test_public_route_allowlist_matches_manifest() -> None:
    with client() as api:
        public = _collect_public(cast(FastAPI, api.app))
    assert public == _EXPECTED_PUBLIC
