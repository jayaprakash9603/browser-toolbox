from __future__ import annotations

import json
import re
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sse_starlette.sse import EventSourceResponse

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import not_found, unprocessable
from app.modules.ai.api import AI_EXECUTOR, AIExecutor, ConsentRequired, UnknownTask

Executor = Annotated[AIExecutor, Depends(inject(AI_EXECUTOR))]

_STOPWORDS = frozenset(
    {
        "the",
        "and",
        "for",
        "with",
        "you",
        "your",
        "our",
        "are",
        "this",
        "that",
        "will",
        "from",
        "have",
        "has",
        "job",
        "role",
        "team",
    }
)


class SelectionIn(BaseModel):
    text: str = Field(min_length=1, max_length=8000)
    consent: bool = False


class KeywordEvent(BaseModel):
    keyword: str
    grounded: bool = True


class FormResolveIn(BaseModel):
    fields: list[dict[str, Any]] = Field(default_factory=list)
    consent: bool = False


class FormResolveOut(BaseModel):
    fields: list[dict[str, Any]]


class PageAnalysisIn(BaseModel):
    url: str = Field(min_length=4, max_length=2000)
    title: str | None = None
    consent: bool = False


class PageAnalysisOut(BaseModel):
    status: str
    job_id: str | None = None


def _keywords_from_selection(text: str) -> list[str]:
    tokens = re.findall(r"[A-Za-z][A-Za-z0-9+#.\-]{1,}", text)
    seen: set[str] = set()
    out: list[str] = []
    for token in tokens:
        low = token.lower()
        if low in _STOPWORDS or len(low) < 3:
            continue
        if low in seen:
            continue
        seen.add(low)
        out.append(token)
        if len(out) >= 40:
            break
    return out


def build_ai_router() -> APIRouter:
    router = APIRouter(prefix="/ai", tags=["job-assistant-ai"])

    @router.post(
        "/ats-keywords/stream", operation_id="jaAtsKeywordsStream", openapi_extra=AUTHENTICATED
    )
    async def ats_keywords_stream(
        payload: SelectionIn, principal: CurrentPrincipal
    ) -> EventSourceResponse:
        if not payload.consent:
            raise unprocessable(
                "ai.consent_required", "Explicit consent is required for ATS keyword extraction."
            )

        async def events() -> AsyncIterator[dict[str, str]]:
            keywords = _keywords_from_selection(payload.text)
            yield {
                "event": "status",
                "data": json.dumps({"phase": "keywords", "count": len(keywords)}),
            }
            for index, keyword in enumerate(keywords):
                body = {"index": index, "keyword": keyword, "grounded": keyword in payload.text}
                yield {"event": "keyword", "data": json.dumps(body)}
            yield {"event": "message_end", "data": json.dumps({"user_id": principal.user_id})}

        return EventSourceResponse(events(), ping=15)

    @router.post(
        "/resolve-form-fields",
        operation_id="jaResolveFormFields",
        openapi_extra=AUTHENTICATED,
    )
    async def resolve_form_fields(
        payload: FormResolveIn,
        principal: CurrentPrincipal,
        executor: Executor,
    ) -> FormResolveOut:
        _ = principal
        if not payload.consent:
            raise unprocessable(
                "ai.consent_required",
                "Consent is required to resolve form fields from your profile.",
            )
        try:
            result = await executor.run(
                "job_assistant.resolve_fields",
                user_id=principal.user_id,
                variables={"fields": payload.fields},
                consent=True,
            )
            fields = result.output.get("fields")
            if isinstance(fields, list):
                return FormResolveOut(fields=fields)
        except UnknownTask:
            pass
        except ConsentRequired as error:
            raise unprocessable("ai.consent_required", str(error)) from error
        # Heuristic fallback: echo labels only
        resolved = [
            {**field, "suggested_value": field.get("label") or field.get("name")}
            for field in payload.fields
        ]
        return FormResolveOut(fields=resolved)

    @router.post("/extract-job", operation_id="jaExtractJob", openapi_extra=AUTHENTICATED)
    async def extract_job(
        payload: SelectionIn,
        principal: CurrentPrincipal,
        executor: Executor,
    ) -> dict[str, Any]:
        if not payload.consent:
            raise unprocessable("ai.consent_required", "Consent is required for job extraction.")
        try:
            result = await executor.run(
                "job_assistant.extract_job",
                user_id=principal.user_id,
                variables={"text": payload.text},
                consent=True,
            )
            return dict(result.output)
        except UnknownTask as error:
            raise not_found(str(error)) from error
        except ConsentRequired as error:
            raise unprocessable("ai.consent_required", str(error)) from error

    @router.post(
        "/page-analysis",
        operation_id="jaPageAnalysis",
        status_code=202,
        openapi_extra=AUTHENTICATED,
    )
    async def page_analysis(
        payload: PageAnalysisIn, principal: CurrentPrincipal
    ) -> PageAnalysisOut:
        _ = principal
        if not payload.consent:
            raise unprocessable("ai.consent_required", "Consent is required for page analysis.")
        return PageAnalysisOut(status="queued", job_id=None)

    return router
