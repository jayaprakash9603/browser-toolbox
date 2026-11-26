from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, EmailStr, Field

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, PUBLIC, CurrentPrincipal
from app.core.http.problems import not_found, unprocessable
from app.core.ports import NotFound
from app.modules.email.api import EMAIL_SERVICE
from app.modules.email.application.service import EmailService

Email = Annotated[EmailService, Depends(inject(EMAIL_SERVICE))]


class AccountIn(BaseModel):
    address: EmailStr = Field(max_length=320)
    access_token: str = Field(min_length=8, max_length=4096)
    provider: str | None = Field(default=None, max_length=32)


class AccountSettingsPatchIn(BaseModel):
    sync_enabled: bool | None = None
    preferred_sync_hour_utc: int | None = Field(default=None, ge=0, le=23)
    lookback_days: int | None = Field(default=None, ge=1, le=90)
    notify_on_updates: bool | None = None


class AccountOut(BaseModel):
    id: str
    address: str
    provider: str
    created_at: datetime
    last_sync_at: datetime | None
    sync_enabled: bool = True
    preferred_sync_hour_utc: int = 9
    lookback_days: int = 14
    notify_on_updates: bool = True
    last_error: str | None = None
    consecutive_failures: int = 0


class CheckpointOut(BaseModel):
    account_id: str
    last_uid: str | None
    history_id: str | None = None
    last_status: str | None = None
    last_error: str | None = None
    last_sync_at: datetime | None


class GmailAuthUrlIn(BaseModel):
    redirect_uri: str | None = Field(default=None, max_length=500)


class GmailExchangeIn(BaseModel):
    code: str = Field(min_length=4, max_length=2048)
    state: str = Field(min_length=4, max_length=256)
    redirect_uri: str | None = Field(default=None, max_length=500)


class RematchIn(BaseModel):
    message_id: str | None = None


class ResolveEmailReviewIn(BaseModel):
    action: Literal["link_and_apply", "keep_manual", "dismiss"]
    application_id: str | None = None
    override_status: str | None = None


def _account_out(row: Any) -> AccountOut:
    return AccountOut(
        id=row.id,
        address=row.address,
        provider=row.provider,
        created_at=row.created_at,
        last_sync_at=row.last_sync_at,
        sync_enabled=row.sync_enabled,
        preferred_sync_hour_utc=row.preferred_sync_hour_utc,
        lookback_days=row.lookback_days,
        notify_on_updates=row.notify_on_updates,
        last_error=row.last_error,
        consecutive_failures=row.consecutive_failures,
    )


def build_router() -> APIRouter:
    router = APIRouter(tags=["email"])

    @router.get("/accounts", operation_id="emailListAccounts", openapi_extra=AUTHENTICATED)
    async def list_accounts(principal: CurrentPrincipal, email: Email) -> list[AccountOut]:
        rows = await email.list_accounts(principal.user_id)
        return [_account_out(row) for row in rows]

    @router.post(
        "/accounts",
        status_code=status.HTTP_201_CREATED,
        operation_id="emailConnectAccount",
        openapi_extra=AUTHENTICATED,
    )
    async def connect_account(
        payload: AccountIn, principal: CurrentPrincipal, email: Email
    ) -> AccountOut:
        account = await email.connect_account(
            principal.user_id,
            address=str(payload.address),
            access_token=payload.access_token,
            provider=payload.provider,
        )
        return _account_out(account)

    @router.patch(
        "/accounts/{account_id}/settings",
        operation_id="emailUpdateAccountSettings",
        openapi_extra=AUTHENTICATED,
    )
    async def patch_account_settings(
        account_id: str,
        payload: AccountSettingsPatchIn,
        principal: CurrentPrincipal,
        email: Email,
    ) -> AccountOut:
        try:
            row = await email.update_account_settings(
                principal.user_id, account_id, payload.model_dump(exclude_unset=True)
            )
        except NotFound as error:
            raise not_found("Account") from error
        return _account_out(row)

    @router.delete(
        "/accounts/{account_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        operation_id="emailDeleteAccount",
        openapi_extra=AUTHENTICATED,
    )
    async def delete_account(account_id: str, principal: CurrentPrincipal, email: Email) -> None:
        try:
            await email.delete_account(principal.user_id, account_id)
        except NotFound as error:
            raise not_found("Account") from error

    @router.post(
        "/gmail/auth-url",
        operation_id="emailGmailAuthUrl",
        openapi_extra=AUTHENTICATED,
    )
    async def gmail_auth_url(
        principal: CurrentPrincipal,
        email: Email,
        payload: GmailAuthUrlIn | None = None,
    ) -> dict[str, Any]:
        return email.build_gmail_auth_url(
            principal.user_id,
            redirect_uri=payload.redirect_uri if payload else None,
        )

    @router.get(
        "/gmail/callback",
        operation_id="emailGmailCallback",
        openapi_extra=PUBLIC,
        response_class=HTMLResponse,
    )
    async def gmail_callback(
        email: Email,
        code: Annotated[str | None, Query()] = None,
        state: Annotated[str | None, Query()] = None,
        error: Annotated[str | None, Query()] = None,
    ) -> HTMLResponse:
        if error:
            return HTMLResponse(
                f"<html><body style='font-family:system-ui;padding:24px'>"
                f"<h3>Gmail connection cancelled</h3><p>{error}</p>"
                f"<p>You may close this window.</p></body></html>",
                status_code=400,
            )
        if not code or not state:
            return HTMLResponse(
                "<html><body style='font-family:system-ui;padding:24px'>"
                "<h3>Missing OAuth code or state</h3></body></html>",
                status_code=400,
            )
        try:
            account = await email.complete_gmail_callback(code=code, state=state)
        except Exception as exc:
            return HTMLResponse(
                f"<html><body style='font-family:system-ui;padding:24px'>"
                f"<h3>Gmail connection failed</h3><p>{exc}</p></body></html>",
                status_code=400,
            )
        return HTMLResponse(
            f"<html><body style='font-family:system-ui;padding:24px'>"
            f"<h3>Connected {account.address}</h3>"
            f"<p>Gmail read-only sync is now active in Browser Tool Box. "
            f"You can close this tab.</p>"
            f"<script>setTimeout(()=>window.close(), 1500);</script></body></html>"
        )

    @router.post(
        "/gmail/exchange",
        operation_id="emailGmailExchange",
        openapi_extra=AUTHENTICATED,
    )
    async def gmail_exchange(
        payload: GmailExchangeIn, principal: CurrentPrincipal, email: Email
    ) -> AccountOut:
        try:
            account = await email.exchange_gmail_code(
                principal.user_id,
                code=payload.code,
                state=payload.state,
                redirect_uri=payload.redirect_uri,
            )
        except ValueError as error:
            raise unprocessable("email.oauth_invalid_state", str(error)) from error
        return _account_out(account)

    @router.post(
        "/accounts/{account_id}/sync",
        operation_id="emailSyncAccount",
        openapi_extra=AUTHENTICATED,
    )
    async def sync_account(
        account_id: str, principal: CurrentPrincipal, email: Email
    ) -> dict[str, object]:
        try:
            return await email.sync_account(principal.user_id, account_id)
        except NotFound as error:
            raise not_found("Account") from error

    @router.post(
        "/sync",
        operation_id="emailSyncAllAccounts",
        openapi_extra=AUTHENTICATED,
    )
    async def sync_all(principal: CurrentPrincipal, email: Email) -> dict[str, Any]:
        return await email.sync_all_accounts(principal.user_id, trigger="manual")

    @router.get(
        "/sync-status",
        operation_id="emailSyncStatus",
        openapi_extra=AUTHENTICATED,
    )
    async def sync_status(principal: CurrentPrincipal, email: Email) -> dict[str, Any]:
        return await email.get_sync_status(principal.user_id)

    @router.get(
        "/job-updates",
        operation_id="emailListJobUpdates",
        openapi_extra=AUTHENTICATED,
    )
    async def list_job_updates(
        principal: CurrentPrincipal,
        email: Email,
        application_id: Annotated[str | None, Query()] = None,
        match_state: Annotated[str | None, Query()] = None,
        limit: Annotated[int, Query(ge=1, le=200)] = 50,
    ) -> list[dict[str, Any]]:
        return await email.list_job_updates(
            principal.user_id,
            application_id=application_id,
            match_state=match_state,
            limit=limit,
        )

    @router.post(
        "/match",
        operation_id="emailRematchMessages",
        openapi_extra=AUTHENTICATED,
    )
    async def rematch_messages(
        principal: CurrentPrincipal,
        email: Email,
        payload: RematchIn | None = None,
    ) -> dict[str, Any]:
        return await email.rematch_messages(
            principal.user_id, message_id=payload.message_id if payload else None
        )

    @router.get(
        "/review",
        operation_id="emailListReviewMessages",
        openapi_extra=AUTHENTICATED,
    )
    async def list_review_messages(
        principal: CurrentPrincipal,
        email: Email,
        limit: Annotated[int, Query(ge=1, le=200)] = 50,
    ) -> list[dict[str, Any]]:
        return await email.list_job_updates(principal.user_id, match_state="review", limit=limit)

    @router.post(
        "/review/{message_id}/resolve",
        operation_id="emailResolveReviewMessage",
        openapi_extra=AUTHENTICATED,
    )
    async def resolve_review(
        message_id: str,
        payload: ResolveEmailReviewIn,
        principal: CurrentPrincipal,
        email: Email,
    ) -> dict[str, Any]:
        try:
            return await email.resolve_review_message(
                principal.user_id,
                message_id,
                action=payload.action,
                application_id=payload.application_id,
                override_status=payload.override_status,
            )
        except NotFound as error:
            raise not_found("Message") from error
        except ValueError as error:
            raise unprocessable("email.invalid_action", str(error)) from error

    @router.get(
        "/accounts/{account_id}/checkpoint",
        operation_id="emailSyncCheckpoint",
        openapi_extra=AUTHENTICATED,
    )
    async def checkpoint(
        account_id: str, principal: CurrentPrincipal, email: Email
    ) -> CheckpointOut:
        try:
            row = await email.checkpoint(principal.user_id, account_id)
        except NotFound as error:
            raise not_found("Account") from error
        return CheckpointOut(
            account_id=row.account_id,
            last_uid=row.last_uid,
            history_id=row.history_id,
            last_status=row.last_status,
            last_error=row.last_error,
            last_sync_at=row.last_sync_at,
        )

    return router
