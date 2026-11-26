from __future__ import annotations

import json
from collections.abc import AsyncIterator
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, ValidationError
from sse_starlette.sse import EventSourceResponse

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import not_found, too_many_requests, unavailable, unprocessable
from app.modules.ai.api import (
    AI_EXECUTOR,
    AIExecutor,
    ConsentRequired,
    LimitExceeded,
    SchemaValidationFailed,
    UnknownTask,
)

Executor = Annotated[AIExecutor, Depends(inject(AI_EXECUTOR))]

ATS_MAX_KEYWORDS = 40
ATS_MAX_KEYWORD_CHARS = 60
ATS_MAX_EXCERPT_CHARS = 200

AtsCategory = Literal["technical_skill", "tool", "domain", "qualification", "other"]


class SelectionIn(BaseModel):
    text: str = Field(min_length=1, max_length=8000)
    consent: bool = False


class AtsKeywordCandidate(BaseModel):
    text: str = Field(min_length=1, max_length=ATS_MAX_KEYWORD_CHARS)
    category: AtsCategory
    excerpt: str | None = Field(default=None, max_length=ATS_MAX_EXCERPT_CHARS)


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


def _grounded_keywords(
    raw_items: list[object], selection: str
) -> tuple[list[AtsKeywordCandidate], int]:
    """Keep only well-formed, de-duplicated keywords that occur verbatim in the selection.

    Model output is untrusted: anything that does not match the schema or cannot be found in the
    user's selection is dropped and counted, never emitted as a keyword.
    """
    haystack = " ".join(selection.split()).casefold()
    seen: set[str] = set()
    kept: list[AtsKeywordCandidate] = []
    dropped = 0
    for raw in raw_items:
        try:
            candidate = AtsKeywordCandidate.model_validate(raw)
        except ValidationError:
            dropped += 1
            continue
        text = " ".join(candidate.text.split())
        key = text.casefold()
        if not text or key not in haystack:
            dropped += 1
            continue
        if key in seen:
            continue
        excerpt = candidate.excerpt
        if excerpt is not None and " ".join(excerpt.split()).casefold() not in haystack:
            excerpt = None
        seen.add(key)
        kept.append(AtsKeywordCandidate(text=text, category=candidate.category, excerpt=excerpt))
        if len(kept) >= ATS_MAX_KEYWORDS:
            break
    return kept, dropped


def build_ai_router() -> APIRouter:
    router = APIRouter(prefix="/ai", tags=["job-assistant-ai"])

    @router.post(
        "/ats-keywords/stream", operation_id="jaAtsKeywordsStream", openapi_extra=AUTHENTICATED
    )
    async def ats_keywords_stream(
        payload: SelectionIn,
        principal: CurrentPrincipal,
        executor: Executor,
    ) -> EventSourceResponse:
        if not payload.consent:
            raise unprocessable(
                "ai.consent_required", "Explicit consent is required for ATS keyword extraction."
            )
        # Errors are raised before the SSE response starts, so the client gets a normal problem.
        try:
            result = await executor.run(
                "job_assistant.ats_keywords",
                user_id=principal.user_id,
                variables={"text": payload.text},
                consent=True,
            )
        except ConsentRequired as error:
            raise unprocessable("ai.consent_required", str(error)) from error
        except UnknownTask as error:
            raise unavailable(
                "ai.task_unavailable", "ATS keyword analysis is not available on this server."
            ) from error
        except LimitExceeded as error:
            raise too_many_requests(60, str(error)) from error
        except SchemaValidationFailed as error:
            raise unavailable(
                "ai.invalid_output", "The AI provider returned an unusable result. Try again."
            ) from error

        raw_items = result.output.get("keywords") if isinstance(result.output, dict) else None
        if not isinstance(raw_items, list):
            raise unavailable(
                "ai.invalid_output", "The AI provider returned an unusable result. Try again."
            )
        keywords, dropped = _grounded_keywords(raw_items, payload.text)

        async def events() -> AsyncIterator[dict[str, str]]:
            # Results are emitted only after validation; the model call is not
            # simulated as a stream.
            yield {
                "event": "status",
                "data": json.dumps({"phase": "validated", "count": len(keywords)}),
            }
            for seq, keyword in enumerate(keywords, start=1):
                body = {
                    "seq": seq,
                    "text": keyword.text,
                    "category": keyword.category,
                    "excerpt": keyword.excerpt,
                }
                yield {"event": "keyword", "data": json.dumps(body)}
            yield {
                "event": "complete",
                "data": json.dumps({"count": len(keywords), "dropped": dropped}),
            }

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
