from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Request, Response, status
from fastapi.responses import Response as RawResponse
from pydantic import BaseModel, EmailStr, Field

from app import __version__
from app.core.container import Container, ServiceKey, inject
from app.core.http.access import require_permission, require_step_up
from app.core.http.client import client_ip, fingerprint
from app.core.http.etag import expected_version, set_etag
from app.core.http.problems import (
    FieldError,
    ProblemError,
    conflict,
    not_found,
    precondition_failed,
    unprocessable,
)
from app.core.plugins.loader import ModuleGraphError
from app.core.ports import NotFound, StaleVersion
from app.core.query import CollectionQuery
from app.core.query.http import Page, collection, collection_docs
from app.core.runtime.config import RuntimeConfigInvalid
from app.core.security.principal import Principal
from app.core.services import DATABASE, MODULES, PERMISSIONS, RUNTIME
from app.modules.admin.adapters.outbound.platform import platform_counters
from app.modules.admin.application.users import Actor, AdminUsers, InvalidChange, LastAdmin
from app.modules.audit.api import AUDIT, AUDIT_RESOURCE, AuditEntry, AuditRecord
from app.modules.flags.api import FLAG_ADMIN, FlagOverride
from app.modules.users.adapters.inbound.http import PROFILES
from app.modules.users.api import USERS_RESOURCE, EmailTaken, User
from app.modules.users.application.service import ProfileService

ADMIN_USERS = ServiceKey[AdminUsers]("admin.users")
Users = Annotated[AdminUsers, Depends(inject(ADMIN_USERS))]
Profiles = Annotated[ProfileService, Depends(inject(PROFILES))]

PERMISSION_DESCRIPTIONS = {
    "users.read": "See accounts",
    "users.manage": "Invite, suspend, change roles, revoke sessions and delete accounts",
    "modules.manage": "Enable and disable modules",
    "runtime_config.manage": "Change runtime configuration and roll it back",
    "flags.manage": "Set global and per-user feature flags",
    "audit.read": "Read the audit log",
    "health.read": "See platform health",
}


HealthReader = Annotated[Principal, Depends(require_permission("health.read"))]
UserReader = Annotated[Principal, Depends(require_permission("users.read"))]
UserManager = Annotated[Principal, Depends(require_permission("users.manage"))]
ModuleManager = Annotated[Principal, Depends(require_permission("modules.manage"))]
ConfigManager = Annotated[Principal, Depends(require_permission("runtime_config.manage"))]
FlagManager = Annotated[Principal, Depends(require_permission("flags.manage"))]
AuditReader = Annotated[Principal, Depends(require_permission("audit.read"))]
# High-impact changes also need a fresh password confirmation (X-Step-Up).
STEP_UP = Depends(require_step_up)


def actor(request: Request, principal: Principal) -> Actor:
    return Actor(principal.user_id, fingerprint(request, client_ip(request), purpose="ip"))


class AdminUserOut(BaseModel):
    id: str
    email: str
    display_name: str | None
    status: str
    roles: list[str]
    verified: bool
    must_change_password: bool
    created_at: datetime | None
    last_login_at: datetime | None
    locked_until: datetime | None
    avatar_url: str | None
    avatar_uploaded: bool


def _user(user: User) -> AdminUserOut:
    return AdminUserOut(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        status=user.status,
        roles=sorted(user.roles),
        verified=user.verified,
        must_change_password=user.must_change_password,
        created_at=user.created_at,
        last_login_at=user.last_login_at,
        locked_until=user.locked_until,
        avatar_url=user.picture_url,
        avatar_uploaded=user.avatar_uploaded,
    )


class UserPatch(BaseModel):
    roles: list[Literal["user", "admin"]] | None = None
    status: Literal["active", "suspended"] | None = None


class InviteIn(BaseModel):
    email: EmailStr = Field(max_length=320)
    roles: list[Literal["user", "admin"]] = ["user"]


class CreatedOut(BaseModel):
    id: str


class CountOut(BaseModel):
    count: int


class FeatureOut(BaseModel):
    name: str
    key: str
    description: str
    default: bool
    public: bool
    effective: bool | None


class ModuleOut(BaseModel):
    id: str
    key: str
    name: str
    version: str
    description: str
    core: bool
    active: bool
    requires: list[str]
    optional: list[str]
    dependents: list[str]
    api_prefixes: list[str]
    features: list[FeatureOut]
    health: str
    health_detail: str | None


class ModulePatch(BaseModel):
    enabled: bool
    reason: str | None = Field(default=None, max_length=500)


class DescriptorOut(BaseModel):
    key: str
    owner: str
    schema_: dict[str, Any] = Field(alias="schema")
    default: Any
    description: str
    reload_mode: str
    read_only: bool
    overridden: bool
    value: Any

    model_config = {"populate_by_name": True}


class RuntimeConfigOut(BaseModel):
    version: int
    settings: list[DescriptorOut]


class ConfigPatch(BaseModel):
    changes: dict[str, Any]
    reason: str | None = Field(default=None, max_length=500)


class ValidationOut(BaseModel):
    valid: bool
    problems: list[str]
    diff: list[dict[str, Any]]


class RevisionOut(BaseModel):
    version: int
    changed_keys: list[str]
    actor_id: str | None
    reason: str | None
    created_at: datetime
    overrides: dict[str, Any]


class RollbackIn(BaseModel):
    version: int = Field(ge=0)
    reason: str | None = Field(default=None, max_length=500)


class VersionOut(BaseModel):
    version: int


class FlagDefinitionOut(BaseModel):
    key: str
    module: str
    description: str
    default: bool
    public: bool


class FlagOverrideOut(BaseModel):
    key: str
    scope: str
    user_id: str | None
    enabled: bool
    note: str | None
    updated_by: str | None
    updated_at: datetime


class FlagsOut(BaseModel):
    definitions: list[FlagDefinitionOut]
    overrides: list[FlagOverrideOut]


class FlagSet(BaseModel):
    enabled: bool
    scope: Literal["global", "user"] = "global"
    user_id: str | None = Field(default=None, max_length=36)
    note: str | None = Field(default=None, max_length=240)


class AuditOut(BaseModel):
    id: str
    action: str
    actor_id: str | None
    actor_type: str
    target_type: str | None
    target_id: str | None
    outcome: str
    changed_keys: list[str]
    metadata: dict[str, Any]
    request_id: str | None
    created_at: datetime


class PermissionOut(BaseModel):
    name: str
    owner: str
    description: str
    roles: list[str]


class OverviewOut(BaseModel):
    server_version: str
    config_version: int
    modules_active: int
    modules_installed: int
    users: dict[str, int]
    platform: dict[str, int]


class HealthOut(BaseModel):
    status: Literal["ok", "degraded", "down"]
    database: str
    platform: dict[str, int]
    modules: dict[str, dict[str, Any]]


def _override(item: FlagOverride) -> FlagOverrideOut:
    return FlagOverrideOut(
        key=item.key,
        scope=item.scope,
        user_id=item.user_id,
        enabled=item.enabled,
        note=item.note,
        updated_by=item.updated_by,
        updated_at=item.updated_at,
    )


def _audit(entry: AuditEntry) -> AuditOut:
    return AuditOut(
        id=entry.id,
        action=entry.action,
        actor_id=entry.actor_id,
        actor_type=entry.actor_type,
        target_type=entry.target_type,
        target_id=entry.target_id,
        outcome=entry.outcome,
        changed_keys=list(entry.changed_keys),
        metadata=dict(entry.metadata),
        request_id=entry.request_id,
        created_at=entry.created_at,
    )


def _config_problem(problems: list[str]) -> ProblemError:
    return unprocessable(
        "runtime_config.invalid",
        "The configuration change is not valid.",
        [
            FieldError(field=p.split(":", 1)[0], message=p.split(":", 1)[-1].strip())
            for p in problems
        ],
    )


def _container(request: Request) -> Container:
    container: Container = request.app.state.container
    return container


async def _record(request: Request, action: str, principal: Principal, **kwargs: Any) -> None:
    await (
        _container(request)
        .resolve(AUDIT)
        .record(
            AuditRecord(
                action=action,
                actor_id=principal.user_id,
                actor_type="admin",
                ip_fingerprint=fingerprint(request, client_ip(request), purpose="ip"),
                **kwargs,
            )
        )
    )


def build_router() -> APIRouter:
    router = APIRouter(tags=["admin"])

    # overview and health ---------------------------------------------------------------

    @router.get("/overview", operation_id="adminOverview")
    async def overview(request: Request, users: Users, principal: HealthReader) -> OverviewOut:
        container = _container(request)
        modules = container.resolve(MODULES)
        return OverviewOut(
            server_version=__version__,
            config_version=container.resolve(RUNTIME).version,
            modules_active=len(modules.active()),
            modules_installed=len(modules.installed()),
            users=await users.stats(),
            platform=await platform_counters(container.resolve(DATABASE)),
        )

    @router.get("/health", operation_id="adminHealth")
    async def health(request: Request, principal: HealthReader) -> HealthOut:
        container = _container(request)
        modules = container.resolve(MODULES)
        database_ok = await container.resolve(DATABASE).ping()
        report: dict[str, dict[str, Any]] = {}
        worst = "ok" if database_ok else "down"
        for plugin in modules.active():
            result = await modules.health(plugin.info.id)
            report[plugin.info.id] = {
                "status": result.status,
                "detail": result.detail,
                "checks": dict(result.checks),
            }
            if (result.status == "down" and worst != "down") or (
                result.status == "degraded" and worst == "ok"
            ):
                worst = "degraded"
        counters = await platform_counters(container.resolve(DATABASE)) if database_ok else {}
        return HealthOut(
            status=worst,  # type: ignore[arg-type]
            database="ok" if database_ok else "down",
            platform=counters,
            modules=report,
        )

    @router.get("/permissions", operation_id="adminPermissions")
    async def permissions(request: Request, principal: UserReader) -> list[PermissionOut]:
        registry = _container(request).resolve(PERMISSIONS)
        return [
            PermissionOut(
                name=info.name,
                owner=info.owner,
                description=info.description,
                roles=list(info.roles),
            )
            for info in registry.all()
        ]

    # users -------------------------------------------------------------------------------

    @router.get(
        "/users",
        operation_id="adminListUsers",
        openapi_extra=collection_docs(USERS_RESOURCE),
    )
    async def list_users(
        users: Users,
        query: Annotated[CollectionQuery, Depends(collection(USERS_RESOURCE))],
        principal: UserReader,
    ) -> Page[AdminUserOut]:
        result = await users.list(query, principal=principal.user_id)
        return Page[AdminUserOut].of(result, _user)

    @router.get("/users/{user_id}", operation_id="adminGetUser")
    async def get_user(user_id: str, users: Users, principal: UserReader) -> AdminUserOut:
        try:
            return _user(await users.get(user_id))
        except NotFound as error:
            raise not_found("User") from error

    @router.get("/users/{user_id}/avatar", operation_id="adminGetUserAvatar")
    async def get_user_avatar(
        user_id: str, users: Users, profiles: Profiles, principal: UserReader
    ) -> RawResponse:
        try:
            user = await users.get(user_id)
            data, mime = profiles.read_avatar(user)
        except NotFound as error:
            raise not_found("Avatar") from error
        return RawResponse(
            content=data,
            media_type=mime,
            headers={"Cache-Control": "private, max-age=60"},
        )

    @router.post(
        "/users/invite",
        operation_id="adminInviteUser",
        status_code=status.HTTP_201_CREATED,
        dependencies=[STEP_UP],
    )
    async def invite_user(
        payload: InviteIn,
        request: Request,
        users: Users,
        principal: UserManager,
    ) -> CreatedOut:
        try:
            user_id = await users.invite(
                actor(request, principal), payload.email, frozenset(payload.roles)
            )
        except EmailTaken as error:
            raise conflict(
                "users.email_taken", "An account with this email already exists."
            ) from error
        return CreatedOut(id=user_id)

    @router.patch("/users/{user_id}", operation_id="adminUpdateUser", dependencies=[STEP_UP])
    async def update_user(
        user_id: str,
        payload: UserPatch,
        request: Request,
        users: Users,
        principal: UserManager,
    ) -> AdminUserOut:
        try:
            user = await users.update(
                actor(request, principal),
                user_id,
                roles=frozenset(payload.roles) if payload.roles is not None else None,
                status=payload.status,
            )
        except NotFound as error:
            raise not_found("User") from error
        except LastAdmin as error:
            raise conflict(
                "admin.last_admin", "At least one active administrator must remain."
            ) from error
        except InvalidChange as error:
            raise unprocessable("admin.invalid_change", str(error)) from error
        return _user(user)

    @router.post(
        "/users/{user_id}/revoke-sessions",
        operation_id="adminRevokeUserSessions",
        dependencies=[STEP_UP],
    )
    async def revoke_user_sessions(
        user_id: str,
        request: Request,
        users: Users,
        principal: UserManager,
    ) -> CountOut:
        try:
            count = await users.revoke_sessions(actor(request, principal), user_id)
        except NotFound as error:
            raise not_found("User") from error
        return CountOut(count=count)

    @router.post(
        "/users/{user_id}/password-reset",
        operation_id="adminSendPasswordReset",
        status_code=status.HTTP_202_ACCEPTED,
    )
    async def send_reset(
        user_id: str,
        request: Request,
        users: Users,
        principal: UserManager,
    ) -> CountOut:
        sent = await users.send_reset(actor(request, principal), user_id)
        if not sent:
            raise not_found("User")
        return CountOut(count=1)

    @router.delete(
        "/users/{user_id}",
        operation_id="adminDeleteUser",
        status_code=status.HTTP_204_NO_CONTENT,
        dependencies=[STEP_UP],
    )
    async def delete_user(
        user_id: str,
        request: Request,
        users: Users,
        principal: UserManager,
    ) -> Response:
        try:
            await users.delete(actor(request, principal), user_id)
        except NotFound as error:
            raise not_found("User") from error
        except LastAdmin as error:
            raise conflict(
                "admin.last_admin", "At least one active administrator must remain."
            ) from error
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    # modules -----------------------------------------------------------------------------

    @router.get("/modules", operation_id="adminListModules")
    async def list_modules(request: Request, principal: ModuleManager) -> list[ModuleOut]:
        container = _container(request)
        modules = container.resolve(MODULES)
        effective = container.resolve(RUNTIME).effective()
        found: list[ModuleOut] = []
        for plugin in modules.installed():
            info = plugin.info
            active = modules.is_active(info.id)
            result = await modules.health(info.id) if active else None
            found.append(
                ModuleOut(
                    id=info.id,
                    key=info.key,
                    name=info.name,
                    version=info.version,
                    description=info.description,
                    core=info.core,
                    active=active,
                    requires=list(info.requires),
                    optional=list(info.optional),
                    dependents=modules.dependents(info.id),
                    api_prefixes=list(info.api_prefixes),
                    features=[
                        FeatureOut(
                            name=spec.name,
                            key=f"{info.key}.{spec.name}",
                            description=spec.description,
                            default=spec.default,
                            public=spec.public,
                            effective=effective.get(f"modules.{info.id}.features.{spec.name}"),
                        )
                        for spec in modules.features.get(info.id, ())
                    ],
                    health=result.status if result else "disabled",
                    health_detail=result.detail if result else None,
                )
            )
        return found

    @router.patch("/modules/{module_id}", operation_id="adminSetModule", dependencies=[STEP_UP])
    async def set_module(
        module_id: str,
        payload: ModulePatch,
        request: Request,
        response: Response,
        principal: ModuleManager,
    ) -> VersionOut:
        container = _container(request)
        runtime = container.resolve(RUNTIME)
        if container.resolve(MODULES).get(module_id) is None:
            raise not_found("Module")
        key = f"modules.{module_id}.enabled"
        try:
            version = await runtime.patch(
                {key: payload.enabled},
                expected_version=expected_version(request, required=False) or runtime.version,
                actor_id=principal.user_id,
                reason=payload.reason,
            )
        except RuntimeConfigInvalid as error:
            await _record(
                request, "admin.module.toggle", principal, outcome="denied", changed_keys=(key,)
            )
            raise _config_problem(error.problems) from error
        except ModuleGraphError as error:
            raise _config_problem(list(error.problems)) from error
        except StaleVersion as error:
            raise precondition_failed() from error
        await _record(
            request,
            "admin.module.toggle",
            principal,
            target_type="module",
            target_id=module_id,
            changed_keys=(key,),
            metadata={"enabled": payload.enabled, "config_version": version},
        )
        set_etag(response, version)
        return VersionOut(version=version)

    # runtime configuration ---------------------------------------------------------------

    @router.get("/runtime-config", operation_id="adminGetRuntimeConfig")
    async def get_runtime_config(
        request: Request,
        response: Response,
        principal: ConfigManager,
    ) -> RuntimeConfigOut:
        runtime = _container(request).resolve(RUNTIME)
        effective = runtime.effective()
        settings = [
            DescriptorOut(
                key=d.key,
                owner=d.owner,
                schema_=dict(d.schema),
                default=d.default,
                description=d.description,
                reload_mode=d.reload_mode,
                read_only=d.read_only,
                overridden=d.key in runtime.overrides,
                value=effective.get(d.key),
            )
            for d in runtime.descriptors()
        ]
        set_etag(response, runtime.version)
        return RuntimeConfigOut(version=runtime.version, settings=settings)

    @router.post("/runtime-config/validate", operation_id="adminValidateRuntimeConfig")
    async def validate_runtime_config(
        payload: ConfigPatch,
        request: Request,
        principal: ConfigManager,
    ) -> ValidationOut:
        runtime = _container(request).resolve(RUNTIME)
        effective = runtime.effective()
        diff = [
            {"key": key, "from": effective.get(key), "to": value}
            for key, value in sorted(payload.changes.items())
            if effective.get(key) != value
        ]
        try:
            runtime.validate(payload.changes)
        except RuntimeConfigInvalid as error:
            return ValidationOut(valid=False, problems=error.problems, diff=diff)
        return ValidationOut(valid=True, problems=[], diff=diff)

    @router.patch("/runtime-config", operation_id="adminPatchRuntimeConfig", dependencies=[STEP_UP])
    async def patch_runtime_config(
        payload: ConfigPatch,
        request: Request,
        response: Response,
        principal: ConfigManager,
    ) -> VersionOut:
        runtime = _container(request).resolve(RUNTIME)
        expected = expected_version(request, required=True)
        try:
            version = await runtime.patch(
                payload.changes,
                expected_version=expected if expected is not None else runtime.version,
                actor_id=principal.user_id,
                reason=payload.reason,
            )
        except RuntimeConfigInvalid as error:
            await _record(
                request,
                "admin.runtime_config.patch",
                principal,
                outcome="denied",
                changed_keys=tuple(sorted(payload.changes)),
            )
            raise _config_problem(error.problems) from error
        except ModuleGraphError as error:
            raise _config_problem(list(error.problems)) from error
        except StaleVersion as error:
            raise precondition_failed() from error
        await _record(
            request,
            "admin.runtime_config.patch",
            principal,
            target_type="runtime_config",
            changed_keys=tuple(sorted(payload.changes)),
            metadata={"config_version": version},
        )
        set_etag(response, version)
        return VersionOut(version=version)

    @router.get("/runtime-config/revisions", operation_id="adminListRevisions")
    async def list_revisions(
        request: Request,
        principal: ConfigManager,
        limit: Annotated[int, Query(ge=1, le=200)] = 50,
    ) -> list[RevisionOut]:
        runtime = _container(request).resolve(RUNTIME)
        return [
            RevisionOut(
                version=r.version,
                changed_keys=list(r.changed_keys),
                actor_id=r.actor_id,
                reason=r.reason,
                created_at=r.created_at,
                overrides=dict(r.overrides),
            )
            for r in await runtime.revisions(limit)
        ]

    @router.post(
        "/runtime-config/rollback",
        operation_id="adminRollbackRuntimeConfig",
        dependencies=[STEP_UP],
    )
    async def rollback(
        payload: RollbackIn,
        request: Request,
        response: Response,
        principal: ConfigManager,
    ) -> VersionOut:
        runtime = _container(request).resolve(RUNTIME)
        try:
            version = await runtime.rollback(
                payload.version, actor_id=principal.user_id, reason=payload.reason
            )
        except RuntimeConfigInvalid as error:
            raise _config_problem(error.problems) from error
        except StaleVersion as error:
            raise precondition_failed() from error
        await _record(
            request,
            "admin.runtime_config.rollback",
            principal,
            target_type="runtime_config",
            metadata={"to_version": payload.version, "config_version": version},
        )
        set_etag(response, version)
        return VersionOut(version=version)

    # feature flags -----------------------------------------------------------------------

    @router.get("/flags", operation_id="adminListFlags")
    async def list_flags(request: Request, principal: FlagManager) -> FlagsOut:
        flags = _container(request).resolve(FLAG_ADMIN)
        return FlagsOut(
            definitions=[
                FlagDefinitionOut(
                    key=d.key,
                    module=d.module,
                    description=d.description,
                    default=d.default,
                    public=d.public,
                )
                for d in flags.definitions()
            ],
            overrides=[_override(o) for o in await flags.overrides()],
        )

    @router.put("/flags/{key}", operation_id="adminSetFlag")
    async def set_flag(
        key: str,
        payload: FlagSet,
        request: Request,
        principal: FlagManager,
    ) -> FlagOverrideOut:
        flags = _container(request).resolve(FLAG_ADMIN)
        try:
            result = await flags.set(
                key,
                payload.enabled,
                scope=payload.scope,
                user_id=payload.user_id,
                actor_id=principal.user_id,
                note=payload.note,
            )
        except KeyError as error:
            raise not_found("Flag") from error
        except ValueError as error:
            raise unprocessable("flags.invalid", str(error)) from error
        await _record(
            request,
            "admin.flag.set",
            principal,
            target_type="flag",
            target_id=None,
            changed_keys=(key,),
            metadata={
                "scope": payload.scope,
                "enabled": payload.enabled,
                "user_id": payload.user_id,
            },
        )
        return _override(result)

    @router.delete(
        "/flags/{key}", operation_id="adminClearFlag", status_code=status.HTTP_204_NO_CONTENT
    )
    async def clear_flag(
        key: str,
        request: Request,
        principal: FlagManager,
        scope: Annotated[Literal["global", "user"], Query()] = "global",
        user_id: Annotated[str | None, Query(max_length=36)] = None,
    ) -> Response:
        flags = _container(request).resolve(FLAG_ADMIN)
        if not await flags.clear(key, scope=scope, user_id=user_id, actor_id=principal.user_id):
            raise not_found("Flag override")
        await _record(
            request,
            "admin.flag.clear",
            principal,
            target_type="flag",
            changed_keys=(key,),
            metadata={"scope": scope, "user_id": user_id},
        )
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    # audit -------------------------------------------------------------------------------

    @router.get(
        "/audit",
        operation_id="adminListAudit",
        openapi_extra=collection_docs(AUDIT_RESOURCE),
    )
    async def list_audit(
        request: Request,
        query: Annotated[CollectionQuery, Depends(collection(AUDIT_RESOURCE))],
        principal: AuditReader,
    ) -> Page[AuditOut]:
        result = await _container(request).resolve(AUDIT).query(query, principal=principal.user_id)
        return Page[AuditOut].of(result, _audit)

    return router
