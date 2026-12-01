from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Request, Response, UploadFile, status
from fastapi.responses import Response as RawResponse
from pydantic import BaseModel, Field

from app.core.container import ServiceKey, inject
from app.core.http.access import AUTHENTICATED, PASSWORD_CHANGE, CurrentPrincipal
from app.core.http.etag import expected_version, set_etag
from app.core.http.problems import (
    FieldError,
    ProblemError,
    conflict,
    not_found,
    precondition_failed,
    unprocessable,
)
from app.core.ports import NotFound, StaleVersion
from app.modules.users.api import SESSION_REVOKER, SessionRevoker
from app.modules.users.application.service import (
    ProfileService,
    SettingsInvalid,
    UserSettingsService,
)
from app.modules.users.domain.users import AvatarValidationError, LastAdmin, User

PROFILES = ServiceKey[ProfileService]("users.profiles")
USER_SETTINGS = ServiceKey[UserSettingsService]("users.user_settings")


class MeOut(BaseModel):
    id: str
    email: str
    display_name: str | None
    verified: bool
    status: str
    roles: list[str]
    permissions: list[str]
    must_change_password: bool
    created_at: datetime | None
    last_login_at: datetime | None
    avatar_url: str | None
    avatar_uploaded: bool


class MeUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)


class UserSettingsOut(BaseModel):
    version: int
    values: dict[str, dict[str, Any]]


def _me(user: User, permissions: frozenset[str]) -> MeOut:
    return MeOut(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        verified=user.verified,
        status=user.status,
        roles=sorted(user.roles),
        permissions=sorted(permissions),
        must_change_password=user.must_change_password,
        created_at=user.created_at,
        last_login_at=user.last_login_at,
        avatar_url=user.picture_url,
        avatar_uploaded=user.avatar_uploaded,
    )


Profiles = Annotated[ProfileService, Depends(inject(PROFILES))]
SettingsSvc = Annotated[UserSettingsService, Depends(inject(USER_SETTINGS))]
Sessions = Annotated[SessionRevoker, Depends(inject(SESSION_REVOKER))]


def build_users_router() -> APIRouter:
    router = APIRouter(tags=["users"])

    @router.get("/me", operation_id="usersGetMe", openapi_extra=PASSWORD_CHANGE)
    async def get_me(principal: CurrentPrincipal, profiles: Profiles) -> MeOut:
        try:
            user = await profiles.me(principal.user_id)
        except NotFound as error:
            raise not_found("Account") from error
        return _me(user, principal.permissions)

    @router.patch("/me", operation_id="usersUpdateMe", openapi_extra=AUTHENTICATED)
    async def update_me(
        payload: MeUpdate, principal: CurrentPrincipal, profiles: Profiles
    ) -> MeOut:
        name = payload.display_name.strip() if payload.display_name else None
        user = await profiles.update(principal.user_id, display_name=name or None)
        return _me(user, principal.permissions)

    @router.get("/me/avatar", operation_id="usersGetAvatar", openapi_extra=AUTHENTICATED)
    async def get_avatar(principal: CurrentPrincipal, profiles: Profiles) -> RawResponse:
        try:
            user = await profiles.me(principal.user_id)
            data, mime = profiles.read_avatar(user)
        except NotFound as error:
            raise not_found("Avatar") from error
        return RawResponse(
            content=data,
            media_type=mime,
            headers={"Cache-Control": "private, max-age=60"},
        )

    @router.post("/me/avatar", operation_id="usersUploadAvatar", openapi_extra=AUTHENTICATED)
    async def upload_avatar(
        principal: CurrentPrincipal,
        profiles: Profiles,
        file: Annotated[UploadFile, File(...)],
    ) -> MeOut:
        data = await file.read()
        try:
            user = await profiles.upload_avatar(
                principal.user_id, content_type=file.content_type, data=data
            )
        except AvatarValidationError as error:
            raise unprocessable("users.avatar_invalid", str(error)) from error
        except NotFound as error:
            raise not_found("Account") from error
        return _me(user, principal.permissions)

    @router.delete(
        "/me/avatar",
        operation_id="usersDeleteAvatar",
        openapi_extra=AUTHENTICATED,
    )
    async def delete_avatar(principal: CurrentPrincipal, profiles: Profiles) -> MeOut:
        try:
            user = await profiles.clear_avatar(principal.user_id)
        except NotFound as error:
            raise not_found("Account") from error
        return _me(user, principal.permissions)

    @router.post("/me/deactivate", operation_id="usersDeactivateMe", openapi_extra=AUTHENTICATED)
    async def deactivate_me(
        principal: CurrentPrincipal, profiles: Profiles, sessions: Sessions
    ) -> MeOut:
        try:
            user = await profiles.deactivate(principal.user_id)
        except NotFound as error:
            raise not_found("Account") from error
        except LastAdmin as error:
            raise conflict(
                "users.last_admin", "At least one active administrator must remain."
            ) from error
        await sessions.revoke_all(principal.user_id, keep=None, reason="deactivated")
        return _me(user, principal.permissions)

    @router.delete(
        "/me",
        operation_id="usersDeleteMe",
        status_code=status.HTTP_204_NO_CONTENT,
        openapi_extra=AUTHENTICATED,
    )
    async def delete_me(
        principal: CurrentPrincipal, profiles: Profiles, sessions: Sessions
    ) -> Response:
        try:
            await profiles.delete_self(principal.user_id)
        except NotFound as error:
            raise not_found("Account") from error
        except LastAdmin as error:
            raise conflict(
                "users.last_admin", "At least one active administrator must remain."
            ) from error
        await sessions.revoke_all(principal.user_id, keep=None, reason="deleted")
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    return router


def build_settings_router() -> APIRouter:
    router = APIRouter(tags=["settings"])

    @router.get("/me", operation_id="settingsGetMine", openapi_extra=AUTHENTICATED)
    async def get_settings(
        principal: CurrentPrincipal, service: SettingsSvc, response: Response
    ) -> UserSettingsOut:
        version, values = await service.get(principal.user_id)
        set_etag(response, version)
        return UserSettingsOut(version=version, values=values)

    @router.get("/me/schema", operation_id="settingsGetSchema", openapi_extra=AUTHENTICATED)
    async def get_schema(service: SettingsSvc) -> dict[str, Any]:
        return service.schema()

    @router.patch("/me", operation_id="settingsUpdateMine", openapi_extra=AUTHENTICATED)
    async def patch_settings(
        payload: dict[str, dict[str, Any]],
        request: Request,
        response: Response,
        principal: CurrentPrincipal,
        service: SettingsSvc,
    ) -> UserSettingsOut:
        try:
            version, values = await service.patch(
                principal.user_id,
                payload,
                expected_version=expected_version(request, required=False),
            )
        except SettingsInvalid as error:
            raise ProblemError(
                422,
                "settings.invalid",
                "Invalid settings",
                "Some settings are invalid.",
                errors=[FieldError(field=f, message=m) for f, m in error.problems],
            ) from error
        except StaleVersion as error:
            raise precondition_failed() from error
        set_etag(response, version)
        return UserSettingsOut(version=version, values=values)

    return router
