from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, EmailStr, Field

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import not_found
from app.core.ports import NotFound
from app.modules.email.api import EMAIL_SERVICE
from app.modules.email.application.service import EmailService

Email = Annotated[EmailService, Depends(inject(EMAIL_SERVICE))]


class AccountIn(BaseModel):
    address: EmailStr = Field(max_length=320)
    access_token: str = Field(min_length=8, max_length=4096)


class AccountOut(BaseModel):
    id: str
    address: str
    provider: str
    created_at: datetime
    last_sync_at: datetime | None


class CheckpointOut(BaseModel):
    account_id: str
    last_uid: str | None
    last_sync_at: datetime | None


def build_router() -> APIRouter:
    router = APIRouter(tags=["email"])

    @router.get("/accounts", operation_id="emailListAccounts", openapi_extra=AUTHENTICATED)
    async def list_accounts(principal: CurrentPrincipal, email: Email) -> list[AccountOut]:
        rows = await email.list_accounts(principal.user_id)
        return [
            AccountOut(
                id=row.id,
                address=row.address,
                provider=row.provider,
                created_at=row.created_at,
                last_sync_at=row.last_sync_at,
            )
            for row in rows
        ]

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
        )
        return AccountOut(
            id=account.id,
            address=account.address,
            provider=account.provider,
            created_at=account.created_at,
            last_sync_at=account.last_sync_at,
        )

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
            last_sync_at=row.last_sync_at,
        )

    return router
