from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict

from app import __version__
from app.core.container import Container
from app.core.http.access import PUBLIC, OptionalPrincipal
from app.core.runtime.capabilities import SCHEMA_VERSION, build_manifest, manifest_etag
from app.core.runtime.features import FLAG_OVERRIDES
from app.core.services import DATABASE, MODULES, RUNTIME


class Health(BaseModel):
    status: Literal["ok"]
    version: str


class Readiness(BaseModel):
    status: Literal["ready", "unavailable"]
    checks: dict[str, str]


class VersionInfo(BaseModel):
    server_version: str
    api_version: str
    manifest_schema_version: int


class ModuleEntry(BaseModel):
    model_config = ConfigDict(extra="allow")

    enabled: bool
    version: str
    features: dict[str, bool]
    capabilities: list[str]
    public: list[str]
    status: dict[str, Any] | None = None


class CapabilityManifest(BaseModel):
    schema_version: int
    server_version: str
    config_version: int
    issued_at: str
    expires_at: str
    modules: dict[str, ModuleEntry]


def build_router() -> APIRouter:
    router = APIRouter(tags=["meta"])

    @router.get("/health", operation_id="getHealth", openapi_extra=PUBLIC)
    async def health() -> Health:
        return Health(status="ok", version=__version__)

    @router.get(
        "/ready",
        operation_id="getReadiness",
        openapi_extra=PUBLIC,
        responses={503: {"model": Readiness, "description": "A dependency is down"}},
    )
    async def ready(request: Request) -> Response:
        container: Container = request.app.state.container
        database_ok = await container.resolve(DATABASE).ping()
        body = Readiness(
            status="ready" if database_ok else "unavailable",
            checks={"database": "ok" if database_ok else "down"},
        )
        return JSONResponse(body.model_dump(), status_code=200 if database_ok else 503)

    @router.get("/version", operation_id="getVersion", openapi_extra=PUBLIC)
    async def version() -> VersionInfo:
        return VersionInfo(
            server_version=__version__, api_version="v1", manifest_schema_version=SCHEMA_VERSION
        )

    @router.get(
        "/capabilities",
        operation_id="getCapabilities",
        openapi_extra=PUBLIC,
        response_model=CapabilityManifest,
        responses={304: {"description": "Not modified"}},
    )
    async def capabilities(request: Request, principal: OptionalPrincipal) -> Response:
        container: Container = request.app.state.container
        manifest = await build_manifest(
            modules=container.resolve(MODULES),
            runtime=container.resolve(RUNTIME),
            flags=container.resolve(FLAG_OVERRIDES) if container.has(FLAG_OVERRIDES) else None,
            principal=principal,
            ttl_s=request.app.state.settings.runtime.manifest_ttl_s,
        )
        tag = manifest_etag(manifest)
        headers = {"ETag": tag, "Vary": "Authorization"}
        if request.headers.get("if-none-match") == tag:
            return Response(status_code=304, headers=headers)
        return JSONResponse(manifest, headers=headers)

    return router
