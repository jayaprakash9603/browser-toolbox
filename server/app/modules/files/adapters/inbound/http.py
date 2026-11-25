from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import not_found
from app.core.ports import NotFound
from app.modules.files.api import FILES_SERVICE
from app.modules.files.application.service import FilesService


class PresignIn(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    content_type: str = Field(default="application/octet-stream", max_length=120)
    size_bytes: int = Field(default=0, ge=0, le=52_428_800)


class PresignOut(BaseModel):
    upload_id: str
    method: str
    url: str
    headers: dict[str, str]
    expires_at: int
    status: str


class UploadOut(BaseModel):
    id: str
    filename: str
    content_type: str
    size_bytes: int
    storage_key: str
    status: str
    created_at: datetime


Files = Annotated[FilesService, Depends(inject(FILES_SERVICE))]


def build_router() -> APIRouter:
    router = APIRouter(tags=["files"])

    @router.post("/presigned", operation_id="filesPresigned", openapi_extra=AUTHENTICATED)
    async def presigned(
        payload: PresignIn, principal: CurrentPrincipal, service: Files
    ) -> PresignOut:
        result: dict[str, Any] = await service.create_presigned(
            principal.user_id,
            payload.filename,
            payload.content_type,
            payload.size_bytes,
        )
        headers = result.get("headers")
        return PresignOut(
            upload_id=str(result["upload_id"]),
            method=str(result["method"]),
            url=str(result["url"]),
            headers=dict(headers) if isinstance(headers, dict) else {},
            expires_at=int(result["expires_at"]),
            status=str(result["status"]),
        )

    @router.get("/{upload_id}", operation_id="filesGetUpload", openapi_extra=AUTHENTICATED)
    async def get_upload(upload_id: str, principal: CurrentPrincipal, service: Files) -> UploadOut:
        try:
            row = await service.metadata(principal.user_id, upload_id)
        except NotFound as error:
            raise not_found(str(error)) from error
        return UploadOut(
            id=row.id,
            filename=row.filename,
            content_type=row.content_type,
            size_bytes=row.size_bytes,
            storage_key=row.storage_key,
            status=row.status,
            created_at=row.created_at,
        )

    return router
