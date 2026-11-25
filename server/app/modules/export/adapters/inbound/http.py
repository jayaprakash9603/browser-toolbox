from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.modules.export.api import EXPORT_SERVICE
from app.modules.export.application.service import ExportService


class ImportPreviewIn(BaseModel):
    rows: list[dict[str, Any]] = Field(default_factory=list, max_length=500)


class ImportPreviewOut(BaseModel):
    status: str
    accepted_rows: int
    rejected_rows: int
    preview: list[dict[str, Any]]


Exports = Annotated[ExportService, Depends(inject(EXPORT_SERVICE))]


def build_router() -> APIRouter:
    router = APIRouter(tags=["export"])

    @router.post(
        "/jobs.csv",
        operation_id="exportJobsCsv",
        response_class=PlainTextResponse,
        openapi_extra=AUTHENTICATED,
    )
    async def jobs_csv(principal: CurrentPrincipal, service: Exports) -> PlainTextResponse:
        body = await service.jobs_csv(principal.user_id)
        return PlainTextResponse(body, media_type="text/csv")

    @router.post(
        "/import/preview",
        operation_id="exportImportPreview",
        openapi_extra=AUTHENTICATED,
    )
    async def import_preview(
        payload: ImportPreviewIn, principal: CurrentPrincipal, service: Exports
    ) -> ImportPreviewOut:
        result = await service.import_preview(principal.user_id, payload.rows)
        return ImportPreviewOut(**result)

    return router
