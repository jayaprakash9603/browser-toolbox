from __future__ import annotations

from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import not_found
from app.modules.rag.api import RAG_SERVICE
from app.modules.rag.application.service import RagService
from app.modules.rag.domain.errors import UnknownRagSource


class SourceOut(BaseModel):
    module: str
    id: str
    name: str
    description: str
    tags: list[str]


class IndexIn(BaseModel):
    source_id: str = Field(min_length=1, max_length=80)
    document_id: str = Field(min_length=1, max_length=120)
    chunks: list[str] = Field(min_length=1, max_length=500)


class IndexOut(BaseModel):
    indexed_chunks: int


class StatusOut(BaseModel):
    source_id: str
    chunks_total: int
    chunks_pending_embed: int


class ProductStatusOut(BaseModel):
    source_id: str
    documents_total: int
    chunks_total: int
    chunks_pending_embed: int


class SearchIn(BaseModel):
    query: str = Field(min_length=1, max_length=4000)
    limit: int = Field(default=8, ge=1, le=32)
    scope: Literal["user", "product", "all"] = "all"
    document_type: str | None = Field(default=None, max_length=80)
    tool: str | None = Field(default=None, max_length=120)


class SearchHitOut(BaseModel):
    chunk_id: str
    source_id: str
    document_id: str
    text: str
    score: float
    scope: str = "user"
    section_title: str = ""
    metadata: dict[str, Any] = Field(default_factory=dict)


class SearchOut(BaseModel):
    hits: list[SearchHitOut]


Rag = Annotated[RagService, Depends(inject(RAG_SERVICE))]


def build_router() -> APIRouter:
    router = APIRouter(tags=["rag"])

    @router.get("/sources", operation_id="ragListSources", openapi_extra=AUTHENTICATED)
    async def list_sources(_principal: CurrentPrincipal, service: Rag) -> list[SourceOut]:
        return [
            SourceOut(
                module=module,
                id=spec.id,
                name=spec.name,
                description=spec.description,
                tags=list(spec.tags),
            )
            for module, spec in service.list_sources()
        ]

    @router.get("/status", operation_id="ragStatus", openapi_extra=AUTHENTICATED)
    async def status(principal: CurrentPrincipal, service: Rag) -> list[StatusOut]:
        rows = await service.status(principal.user_id)
        return [
            StatusOut(
                source_id=row.source_id,
                chunks_total=row.chunks_total,
                chunks_pending_embed=row.chunks_pending_embed,
            )
            for row in rows
        ]

    @router.get("/product/status", operation_id="ragProductStatus", openapi_extra=AUTHENTICATED)
    async def product_status(_principal: CurrentPrincipal, service: Rag) -> list[ProductStatusOut]:
        rows = await service.product_status()
        return [
            ProductStatusOut(
                source_id=row.source_id,
                documents_total=row.documents_total,
                chunks_total=row.chunks_total,
                chunks_pending_embed=row.chunks_pending_embed,
            )
            for row in rows
        ]

    @router.post("/index", operation_id="ragIndex", openapi_extra=AUTHENTICATED)
    async def index_document(
        payload: IndexIn, principal: CurrentPrincipal, service: Rag
    ) -> IndexOut:
        try:
            indexed = await service.index_document(
                principal.user_id,
                payload.source_id,
                payload.document_id,
                payload.chunks,
            )
        except UnknownRagSource as error:
            raise not_found(str(error)) from error
        return IndexOut(indexed_chunks=indexed)

    @router.post("/search", operation_id="ragSearch", openapi_extra=AUTHENTICATED)
    async def search(payload: SearchIn, principal: CurrentPrincipal, service: Rag) -> SearchOut:
        hits = await service.search(
            principal.user_id,
            payload.query,
            limit=payload.limit,
            scope=payload.scope,
            document_type=payload.document_type,
            tool=payload.tool,
        )
        return SearchOut(
            hits=[
                SearchHitOut(
                    chunk_id=hit.chunk_id,
                    source_id=hit.source_id,
                    document_id=hit.document_id,
                    text=hit.text,
                    score=hit.score,
                    scope=hit.scope,
                    section_title=hit.section_title,
                    metadata=hit.metadata,
                )
                for hit in hits
            ]
        )

    return router
