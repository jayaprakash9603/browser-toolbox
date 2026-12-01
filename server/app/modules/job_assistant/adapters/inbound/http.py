from __future__ import annotations

import json
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.core.container import ServiceKey, inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import ProblemError, conflict, not_found, unprocessable
from app.core.ports import NotFound
from app.core.query import CollectionQuery
from app.core.query.http import Page, collection, collection_docs
from app.core.query.spec import Resource
from app.modules.job_assistant.api import (
    ANSWERS_RESOURCE,
    APPLICATIONS_RESOURCE,
    CAPTURE_RESOURCE,
    COMPANIES_RESOURCE,
    CONTACTS_RESOURCE,
    DOCUMENTS_RESOURCE,
    INTERVIEWS_RESOURCE,
    JA_INTELLIGENCE,
    JOBS_RESOURCE,
    REMINDERS_RESOURCE,
    RESUMES_RESOURCE,
    SNAPSHOTS_RESOURCE,
)
from app.modules.job_assistant.application.intelligence import JobIntelligenceService
from app.modules.job_assistant.application.service import JobAssistantService
from app.modules.job_assistant.domain.ingest import (
    InvalidConfidence,
    MissingIdempotencyKey,
    PayloadConflict,
)
from app.modules.job_assistant.domain.applications import APPLICATION_STATUSES, InvalidTransition
from app.modules.job_assistant.domain.bands import DEFAULT_BANDS, capture_band
from app.modules.job_assistant.domain.fetch_policy import FETCH_SERVER, decide_fetch
from app.modules.job_assistant.domain.page_identity import identify_page

MAX_BATCH_EVENTS = 20
MAX_BATCH_BYTES = 64 * 1024

JA_SERVICE = ServiceKey[JobAssistantService]("job_assistant.service")
Assistant = Annotated[JobAssistantService, Depends(inject(JA_SERVICE))]
Intelligence = Annotated[JobIntelligenceService, Depends(inject(JA_INTELLIGENCE))]


class JobIn(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    company_name: str | None = Field(default=None, max_length=160)
    company_id: str | None = None
    location: str | None = Field(default=None, max_length=160)
    work_mode: str | None = Field(default=None, max_length=32)
    employment_type: str | None = Field(default=None, max_length=48)
    source: str | None = Field(default=None, max_length=40)
    portal_name: str | None = Field(default=None, max_length=80)
    url: str | None = Field(default=None, max_length=1000)
    description_raw: str | None = None


class JobOut(BaseModel):
    id: str
    title: str
    company_name: str | None
    company_id: str | None
    location: str | None
    source: str | None
    url: str | None
    created_at: datetime


class SaveDetectedIn(BaseModel):
    """Body for POST /jobs/save-detected. Has no status field: saving never sets "applied"."""

    title: str = Field(min_length=1, max_length=240)
    company_name: str | None = Field(default=None, max_length=160)
    location: str | None = Field(default=None, max_length=160)
    work_mode: str | None = Field(default=None, max_length=32)
    employment_type: str | None = Field(default=None, max_length=48)
    source: str | None = Field(default=None, max_length=80)
    portal_type: str = Field(default="generic", min_length=1, max_length=40)
    source_type: Literal["browser_detected"] = "browser_detected"
    url: str = Field(min_length=1, max_length=1000)
    canonical_url: str = Field(min_length=1, max_length=1000)
    requisition_id: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, max_length=12000)
    salary_range: str | None = Field(default=None, max_length=120)
    detection_confidence: float = Field(ge=0, le=100)


class SaveDetectedOut(BaseModel):
    application_id: str
    job_id: str
    status: str
    already_existed: bool


class JobByUrlOut(BaseModel):
    saved: bool
    canonical_url: str | None
    application_id: str | None
    job_id: str | None
    status: str | None


class ApplicationIn(BaseModel):
    job_id: str | None = None
    company_id: str | None = None
    company_name: str | None = Field(default=None, max_length=160)
    title: str | None = Field(default=None, max_length=240)
    status: str = "saved"
    portal_name: str | None = Field(default=None, max_length=80)
    job_url: str | None = Field(default=None, max_length=1000)
    application_url: str | None = Field(default=None, max_length=1000)
    notes: str | None = None


class ApplicationPatchIn(BaseModel):
    title: str | None = Field(default=None, max_length=240)
    company_name: str | None = Field(default=None, max_length=160)
    status: str | None = None
    portal_name: str | None = Field(default=None, max_length=80)
    job_url: str | None = Field(default=None, max_length=1000)
    application_url: str | None = Field(default=None, max_length=1000)
    external_application_id: str | None = Field(default=None, max_length=120)
    requisition_id: str | None = Field(default=None, max_length=120)
    confirmation_reference: str | None = Field(default=None, max_length=120)
    notes: str | None = None
    archived: bool | None = None
    manual_status_override: bool | None = None


class ApplicationOut(BaseModel):
    id: str
    job_id: str | None
    company_id: str | None
    title: str | None
    status: str
    applied_at: datetime | None
    created_at: datetime
    updated_at: datetime


class TransitionIn(BaseModel):
    status: str = Field(description="Target status")


class ScrapeIn(BaseModel):
    url: str = Field(min_length=4, max_length=2000)
    job_id: str | None = None


class AnalyzeJobIn(BaseModel):
    job_id: str | None = None
    description: str | None = None
    title: str | None = None
    company_name: str | None = None


class ResolveReviewIn(BaseModel):
    action: Literal["confirm", "merge", "dismiss"]
    company_name: str | None = Field(default=None, max_length=160)
    job_title: str | None = Field(default=None, max_length=240)
    status: str | None = None
    merge_application_id: str | None = None


class BrowserEventIn(BaseModel):
    """One job-page event from the extension. Unknown keys are rejected (422).

    Field names are snake_case; the endpoint dumps them back under their camelCase
    aliases, which is the shape the intelligence service reads.
    """

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    idempotency_key: str | None = Field(default=None, alias="idempotencyKey", max_length=160)
    session_id: str | None = Field(default=None, alias="sessionId", max_length=80)
    event_type: str | None = Field(default=None, alias="eventType", max_length=40)
    state: str | None = Field(default=None, max_length=32)
    classification: str | None = Field(default=None, max_length=32)
    timestamp: str | None = Field(default=None, max_length=40)
    url: str | None = Field(default=None, max_length=2000)
    stage: str | None = Field(default=None, max_length=48)
    chain_stage: str | None = Field(default=None, alias="chainStage", max_length=48)
    event_id: str | None = Field(default=None, alias="eventId", max_length=160)
    seq: int | None = Field(default=None, ge=0, le=10_000_000)
    stage_index: int | None = Field(default=None, alias="stageIndex", ge=0, le=99)
    schema_version: int | None = Field(default=None, alias="schemaVersion", ge=1, le=100)
    rule_set_version: str | None = Field(default=None, alias="ruleSetVersion", max_length=40)
    job: dict[str, Any] | None = None
    identifiers: dict[str, Any] | None = None
    form_summary: dict[str, Any] | None = Field(default=None, alias="formSummary")
    submission: dict[str, Any] | None = None
    confirmation: dict[str, Any] | None = None
    confidence: dict[str, Any] | None = None
    field_metadata: list[dict[str, Any]] | None = Field(default=None, alias="fieldMetadata", max_length=400)
    evidence: dict[str, Any] | None = None


class PageIdentityIn(BaseModel):
    """Sanitized page features the extension may send. Counts and flags only; no page text beyond short headings."""

    model_config = ConfigDict(extra="forbid")

    url: str = Field(default="", max_length=2000)
    restricted: bool = False
    hasCaptcha: bool = False
    title: str = Field(default="", max_length=300)
    headings: list[str] = Field(default_factory=list, max_length=8)
    pathLooksCareers: bool = False
    hostLooksCareers: bool = False
    knownCareerSite: bool = False
    atsHost: bool = False
    embeddedAtsFrame: bool = False
    distinctJobLinks: int = Field(default=0, ge=0, le=500)
    searchFormWithJobAndLocation: bool = False
    filterControlCount: int = Field(default=0, ge=0, le=500)
    resultCountText: bool = False
    careerNavLinkCount: int = Field(default=0, ge=0, le=500)
    validJobPostingCount: int = Field(default=0, ge=0, le=50)
    jobPostingMatchesVisibleTitle: bool = False
    applyControl: bool = False
    proseHeavy: bool = False


class BrowserEventBatchIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    events: list[BrowserEventIn] = Field(min_length=1, max_length=MAX_BATCH_EVENTS)


def _event_body(event: BrowserEventIn) -> dict[str, Any]:
    return event.model_dump(by_alias=True, exclude_unset=True, exclude_none=True)


def _map_ingest_error(exc: Exception) -> ProblemError:
    if isinstance(exc, MissingIdempotencyKey):
        return unprocessable("idempotency_key_required", str(exc))
    if isinstance(exc, PayloadConflict):
        return conflict("idempotency_conflict", str(exc))
    if isinstance(exc, InvalidConfidence):
        return unprocessable("invalid_confidence", str(exc))
    raise exc


class JsonEntityIn(BaseModel):
    model_config = {"extra": "allow"}


def _crud_routes(router: APIRouter, resource: str, docs_resource: Resource, path: str) -> None:
    openapi = collection_docs(docs_resource)
    list_query = collection(docs_resource)

    @router.get(
        path,
        operation_id=f"jaList{resource.title().replace('_', '')}",
        openapi_extra={**AUTHENTICATED, **openapi},
    )
    async def list_items(
        principal: CurrentPrincipal,
        service: Assistant,
        query: Annotated[CollectionQuery, Depends(list_query)],
    ) -> Page[dict[str, Any]]:
        page = await service.list_resource(principal.user_id, resource, query)
        return Page.of(page, lambda item: item)

    @router.post(
        path,
        status_code=status.HTTP_201_CREATED,
        operation_id=f"jaCreate{resource.title().replace('_', '')}",
        openapi_extra=AUTHENTICATED,
    )
    async def create_item(
        payload: JsonEntityIn,
        principal: CurrentPrincipal,
        service: Assistant,
    ) -> dict[str, Any]:
        return await service.create_resource(
            principal.user_id, resource, payload.model_dump(exclude_unset=True)
        )

    @router.get(
        f"{path}/{{entity_id}}",
        operation_id=f"jaGet{resource.title().replace('_', '')}",
        openapi_extra=AUTHENTICATED,
    )
    async def get_item(
        entity_id: str, principal: CurrentPrincipal, service: Assistant
    ) -> dict[str, Any]:
        try:
            return await service.get_resource(principal.user_id, resource, entity_id)
        except NotFound as error:
            raise not_found(resource.replace("_", " ")) from error

    @router.patch(
        f"{path}/{{entity_id}}",
        operation_id=f"jaUpdate{resource.title().replace('_', '')}",
        openapi_extra=AUTHENTICATED,
    )
    async def patch_item(
        entity_id: str,
        payload: JsonEntityIn,
        principal: CurrentPrincipal,
        service: Assistant,
    ) -> dict[str, Any]:
        try:
            return await service.update_resource(
                principal.user_id,
                resource,
                entity_id,
                payload.model_dump(exclude_unset=True),
            )
        except NotFound as error:
            raise not_found(resource.replace("_", " ")) from error

    @router.delete(
        f"{path}/{{entity_id}}",
        status_code=status.HTTP_204_NO_CONTENT,
        operation_id=f"jaDelete{resource.title().replace('_', '')}",
        openapi_extra=AUTHENTICATED,
    )
    async def delete_item(entity_id: str, principal: CurrentPrincipal, service: Assistant) -> None:
        try:
            await service.delete_resource(principal.user_id, resource, entity_id)
        except NotFound as error:
            raise not_found(resource.replace("_", " ")) from error


def build_router() -> APIRouter:
    router = APIRouter(tags=["job-assistant"])

    @router.get(
        "/profile/autofill-memory",
        operation_id="jaGetAutofillMemory",
        openapi_extra=AUTHENTICATED,
    )
    async def autofill_memory(principal: CurrentPrincipal, service: Assistant) -> dict[str, Any]:
        return await service.profile_autofill_memory(principal.user_id)

    @router.get(
        "/dashboard/overview",
        operation_id="jaDashboardOverview",
        openapi_extra=AUTHENTICATED,
    )
    async def dashboard_overview(principal: CurrentPrincipal, service: Assistant) -> dict[str, Any]:
        return await service.dashboard_overview(principal.user_id)

    @router.get(
        "/analytics",
        operation_id="jaAnalytics",
        openapi_extra=AUTHENTICATED,
    )
    async def analytics(principal: CurrentPrincipal, intel: Intelligence) -> dict[str, Any]:
        return await intel.get_analytics(principal.user_id)

    @router.post(
        "/detect",
        operation_id="jaDetectPage",
        openapi_extra=AUTHENTICATED,
    )
    async def detect_page(
        payload: JsonEntityIn, principal: CurrentPrincipal, intel: Intelligence
    ) -> dict[str, Any]:
        return await intel.classify_page(principal.user_id, payload.model_dump())

    @router.post(
        "/application-events",
        operation_id="jaIngestApplicationEvent",
        openapi_extra=AUTHENTICATED,
    )
    async def ingest_application_event(
        payload: BrowserEventIn, principal: CurrentPrincipal, intel: Intelligence
    ) -> dict[str, Any]:
        try:
            return await intel.ingest_browser_event(principal.user_id, _event_body(payload))
        except (MissingIdempotencyKey, PayloadConflict, InvalidConfidence) as exc:
            raise _map_ingest_error(exc) from exc

    @router.post(
        "/application-events/batch",
        operation_id="jaIngestApplicationEventBatch",
        openapi_extra=AUTHENTICATED,
    )
    async def ingest_application_event_batch(
        payload: BrowserEventBatchIn, principal: CurrentPrincipal, intel: Intelligence
    ) -> dict[str, Any]:
        bodies = [_event_body(event) for event in payload.events]
        if len(json.dumps(bodies, default=str).encode("utf-8")) > MAX_BATCH_BYTES:
            raise ProblemError(413, "batch_too_large", "Payload too large", "A batch may hold at most 64 KB.")
        results: list[dict[str, Any]] = []
        for body in bodies:
            try:
                results.append(await intel.ingest_browser_event(principal.user_id, body))
            except (MissingIdempotencyKey, PayloadConflict, InvalidConfidence) as exc:
                # One bad event does not fail the batch. Its key is reported so the client can drop it.
                results.append({"status": "rejected", "reason": str(exc), "idempotency_key": body.get("idempotencyKey")})
        return {"results": results}

    @router.post(
        "/scrape",
        operation_id="jaScrapeJobPage",
        openapi_extra=AUTHENTICATED,
    )
    async def scrape_job(
        payload: ScrapeIn, principal: CurrentPrincipal, intel: Intelligence
    ) -> dict[str, Any]:
        # Only public listing hosts are fetched. Session, application and confirmation pages
        # are snapshot-only: the browser must send its sanitized snapshot instead.
        decision = decide_fetch(payload.url)
        if decision.action != FETCH_SERVER or decision.url is None:
            raise conflict("snapshot_only", f"Send a page snapshot instead ({decision.reason}).")
        return await intel.scrape_job_url(principal.user_id, url=decision.url, job_id=payload.job_id)

    @router.post(
        "/page-identity/rescore",
        operation_id="jaRescorePageIdentity",
        openapi_extra=AUTHENTICATED,
    )
    async def rescore_page_identity(payload: PageIdentityIn, principal: CurrentPrincipal) -> dict[str, Any]:
        # Re-derives identity from sanitized features. The client's own band is never the write gate.
        data = payload.model_dump()
        data["headings"] = [str(h)[:160] for h in data["headings"]]
        result = identify_page(data)
        return {
            "kind": result.kind,
            "score": result.score,
            "band": capture_band(result.score),
            "displayAllowed": result.display_allowed,
            "detailGate": result.detail_gate,
            "strongFamilies": result.strong_families,
            "reasons": result.reasons,
            "ruleSetVersion": DEFAULT_BANDS.version,
            "userId": principal.user_id,
        }

    @router.post(
        "/analyze",
        operation_id="jaAnalyzeJobDescription",
        openapi_extra=AUTHENTICATED,
    )
    async def analyze_job(
        payload: AnalyzeJobIn, principal: CurrentPrincipal, intel: Intelligence
    ) -> dict[str, Any]:
        try:
            return await intel.analyze_job(
                principal.user_id,
                job_id=payload.job_id,
                description=payload.description,
                title=payload.title,
                company_name=payload.company_name,
            )
        except NotFound as error:
            raise not_found("Job") from error

    @router.get(
        "/detection-settings",
        operation_id="jaGetDetectionSettings",
        openapi_extra=AUTHENTICATED,
    )
    async def get_detection_settings(
        principal: CurrentPrincipal, intel: Intelligence
    ) -> dict[str, Any]:
        return await intel.get_detection_settings(principal.user_id)

    @router.patch(
        "/detection-settings",
        operation_id="jaUpdateDetectionSettings",
        openapi_extra=AUTHENTICATED,
    )
    async def patch_detection_settings(
        payload: JsonEntityIn, principal: CurrentPrincipal, intel: Intelligence
    ) -> dict[str, Any]:
        return await intel.update_detection_settings(
            principal.user_id, payload.model_dump(exclude_unset=True)
        )

    @router.get(
        "/review-queue",
        operation_id="jaListReviewQueue",
        openapi_extra=AUTHENTICATED,
    )
    async def list_review_queue(
        principal: CurrentPrincipal,
        intel: Intelligence,
        review_state: Annotated[str | None, Query()] = "pending",
    ) -> list[dict[str, Any]]:
        return await intel.list_review_queue(principal.user_id, review_state=review_state)

    @router.post(
        "/review-queue/{candidate_id}/resolve",
        operation_id="jaResolveReviewItem",
        openapi_extra=AUTHENTICATED,
    )
    async def resolve_review_item(
        candidate_id: str,
        payload: ResolveReviewIn,
        principal: CurrentPrincipal,
        intel: Intelligence,
    ) -> dict[str, Any]:
        try:
            return await intel.resolve_review_item(
                principal.user_id,
                candidate_id,
                action=payload.action,
                company_name=payload.company_name,
                job_title=payload.job_title,
                status=payload.status,
                merge_application_id=payload.merge_application_id,
            )
        except NotFound as error:
            raise not_found(str(error)) from error

    @router.get(
        "/jobs",
        operation_id="jaListJobs",
        openapi_extra={**AUTHENTICATED, **collection_docs(JOBS_RESOURCE)},
    )
    async def list_jobs(
        principal: CurrentPrincipal,
        service: Assistant,
        query: Annotated[CollectionQuery, Depends(collection(JOBS_RESOURCE))],
    ) -> Page[dict[str, Any]]:
        page = await service.list_jobs(principal.user_id, query)
        return Page.of(page, lambda item: item)

    @router.post(
        "/jobs",
        status_code=status.HTTP_201_CREATED,
        operation_id="jaCreateJob",
        openapi_extra=AUTHENTICATED,
    )
    async def create_job(payload: JobIn, principal: CurrentPrincipal, service: Assistant) -> JobOut:
        job = await service.create_job(principal.user_id, payload.model_dump(exclude_unset=True))
        return JobOut(
            id=job.id,
            title=job.title,
            company_name=job.company_name,
            company_id=job.company_id,
            location=job.location,
            source=job.source,
            url=job.url,
            created_at=job.created_at,
        )

    @router.post(
        "/jobs/save-detected",
        status_code=status.HTTP_201_CREATED,
        operation_id="jaSaveDetectedJob",
        openapi_extra=AUTHENTICATED,
    )
    async def save_detected_job(
        payload: SaveDetectedIn, principal: CurrentPrincipal, service: Assistant
    ) -> SaveDetectedOut:
        result = await service.save_detected_job(principal.user_id, payload.model_dump())
        return SaveDetectedOut(**result)

    @router.post(
        "/jobs/mark-applied-detected",
        status_code=status.HTTP_201_CREATED,
        operation_id="jaMarkDetectedApplied",
        openapi_extra=AUTHENTICATED,
    )
    async def mark_detected_applied(
        payload: SaveDetectedIn, principal: CurrentPrincipal, service: Assistant
    ) -> SaveDetectedOut:
        result = await service.mark_detected_applied(principal.user_id, payload.model_dump())
        return SaveDetectedOut(**result)

    @router.get(
        "/jobs/by-url",
        operation_id="jaLookupJobByUrl",
        openapi_extra=AUTHENTICATED,
    )
    async def lookup_job_by_url(
        principal: CurrentPrincipal,
        service: Assistant,
        url: Annotated[str, Query(min_length=8, max_length=1000)],
    ) -> JobByUrlOut:
        result = await service.lookup_job_by_url(principal.user_id, url)
        return JobByUrlOut(**result)

    @router.get(
        "/jobs/{job_id}",
        operation_id="jaGetJob",
        openapi_extra=AUTHENTICATED,
    )
    async def get_job(
        job_id: str, principal: CurrentPrincipal, service: Assistant
    ) -> dict[str, Any]:
        try:
            return await service.get_job(principal.user_id, job_id)
        except NotFound as error:
            raise not_found("Job") from error

    @router.get(
        "/applications",
        operation_id="jaListApplications",
        openapi_extra={**AUTHENTICATED, **collection_docs(APPLICATIONS_RESOURCE)},
    )
    async def list_applications(
        principal: CurrentPrincipal,
        service: Assistant,
        query: Annotated[CollectionQuery, Depends(collection(APPLICATIONS_RESOURCE))],
    ) -> Page[dict[str, Any]]:
        page = await service.list_applications(principal.user_id, query)
        return Page.of(page, lambda item: item)

    @router.post(
        "/applications",
        status_code=status.HTTP_201_CREATED,
        operation_id="jaCreateApplication",
        openapi_extra=AUTHENTICATED,
    )
    async def create_application(
        payload: ApplicationIn, principal: CurrentPrincipal, service: Assistant
    ) -> ApplicationOut:
        if payload.status not in APPLICATION_STATUSES:
            raise unprocessable(
                "job_assistant.invalid_status",
                f"status must be one of: {', '.join(APPLICATION_STATUSES)}",
            )
        app = await service.create_application(
            principal.user_id, payload.model_dump(exclude_unset=True)
        )
        return ApplicationOut(
            id=app.id,
            job_id=app.job_id,
            company_id=app.company_id,
            title=app.title,
            status=app.status,
            applied_at=app.applied_at,
            created_at=app.created_at,
            updated_at=app.updated_at,
        )

    @router.get(
        "/applications/{application_id}",
        operation_id="jaGetApplication",
        openapi_extra=AUTHENTICATED,
    )
    async def get_application(
        application_id: str, principal: CurrentPrincipal, service: Assistant
    ) -> dict[str, Any]:
        try:
            return await service.get_application_detail(principal.user_id, application_id)
        except NotFound as error:
            raise not_found("Application") from error

    @router.patch(
        "/applications/{application_id}",
        operation_id="jaUpdateApplication",
        openapi_extra=AUTHENTICATED,
    )
    async def patch_application(
        application_id: str,
        payload: ApplicationPatchIn,
        principal: CurrentPrincipal,
        service: Assistant,
    ) -> dict[str, Any]:
        if payload.status is not None and payload.status not in APPLICATION_STATUSES:
            raise unprocessable(
                "job_assistant.invalid_status",
                f"status must be one of: {', '.join(APPLICATION_STATUSES)}",
            )
        try:
            return await service.update_application(
                principal.user_id, application_id, payload.model_dump(exclude_unset=True)
            )
        except NotFound as error:
            raise not_found("Application") from error

    @router.delete(
        "/applications/{application_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        operation_id="jaDeleteApplication",
        openapi_extra=AUTHENTICATED,
    )
    async def delete_application(
        application_id: str, principal: CurrentPrincipal, service: Assistant
    ) -> None:
        try:
            await service.delete_application(principal.user_id, application_id)
        except NotFound as error:
            raise not_found("Application") from error

    @router.post(
        "/applications/{application_id}/transition",
        operation_id="jaTransitionApplication",
        openapi_extra=AUTHENTICATED,
    )
    async def transition_application(
        application_id: str,
        payload: TransitionIn,
        principal: CurrentPrincipal,
        service: Assistant,
    ) -> ApplicationOut:
        if payload.status not in APPLICATION_STATUSES:
            raise unprocessable(
                "job_assistant.invalid_status",
                f"status must be one of: {', '.join(APPLICATION_STATUSES)}",
            )
        try:
            app = await service.transition_application(
                principal.user_id, application_id, to_status=payload.status
            )
        except InvalidTransition as error:
            raise unprocessable(
                "job_assistant.invalid_transition",
                str(error),
            ) from error
        except NotFound as error:
            raise not_found("Application") from error
        return ApplicationOut(
            id=app.id,
            job_id=app.job_id,
            company_id=app.company_id,
            title=app.title,
            status=app.status,
            applied_at=app.applied_at,
            created_at=app.created_at,
            updated_at=app.updated_at,
        )

    @router.post(
        "/applications/{application_id}/undo",
        operation_id="jaUndoApplicationTransition",
        openapi_extra=AUTHENTICATED,
    )
    async def undo_application(
        application_id: str, principal: CurrentPrincipal, service: Assistant
    ) -> ApplicationOut:
        try:
            app = await service.undo_application(principal.user_id, application_id)
        except NotFound as error:
            raise not_found("Undoable transition") from error
        return ApplicationOut(
            id=app.id,
            job_id=app.job_id,
            company_id=app.company_id,
            title=app.title,
            status=app.status,
            applied_at=app.applied_at,
            created_at=app.created_at,
            updated_at=app.updated_at,
        )

    @router.post(
        "/detection/sessions",
        operation_id="jaUpsertDetectionSession",
        openapi_extra=AUTHENTICATED,
    )
    async def upsert_detection_session(
        payload: JsonEntityIn, principal: CurrentPrincipal, service: Assistant
    ) -> dict[str, Any]:
        return await service.upsert_detection_session(principal.user_id, payload.model_dump())

    @router.get(
        "/detection/sessions/{session_id}",
        operation_id="jaGetDetectionSession",
        openapi_extra=AUTHENTICATED,
    )
    async def get_detection_session(
        session_id: str, principal: CurrentPrincipal, service: Assistant
    ) -> dict[str, Any]:
        try:
            return await service.get_detection_session(principal.user_id, session_id)
        except NotFound as error:
            raise not_found("Detection session") from error

    @router.get(
        "/applications/{application_id}/timeline",
        operation_id="jaApplicationTimeline",
        openapi_extra=AUTHENTICATED,
    )
    async def application_timeline(
        application_id: str, principal: CurrentPrincipal, service: Assistant
    ) -> dict[str, Any]:
        try:
            return await service.application_timeline(principal.user_id, application_id)
        except NotFound as error:
            raise not_found("Application") from error

    @router.post(
        "/email-verification/schedule",
        operation_id="jaScheduleEmailVerification",
        openapi_extra=AUTHENTICATED,
    )
    async def schedule_email_verification(
        payload: JsonEntityIn, principal: CurrentPrincipal, service: Assistant
    ) -> dict[str, Any]:
        try:
            return await service.schedule_email_verification(
                principal.user_id, payload.model_dump()
            )
        except NotFound as error:
            raise not_found("Application") from error

    @router.get(
        "/email-verification/{task_id}",
        operation_id="jaGetEmailVerification",
        openapi_extra=AUTHENTICATED,
    )
    async def get_email_verification(
        task_id: str, principal: CurrentPrincipal, service: Assistant
    ) -> dict[str, Any]:
        try:
            return await service.get_email_verification_task(principal.user_id, task_id)
        except NotFound as error:
            raise not_found("Email verification task") from error

    _crud_routes(router, "companies", COMPANIES_RESOURCE, "/companies")
    _crud_routes(router, "resumes", RESUMES_RESOURCE, "/resumes")
    _crud_routes(router, "answers", ANSWERS_RESOURCE, "/answers")
    _crud_routes(router, "contacts", CONTACTS_RESOURCE, "/contacts")
    _crud_routes(router, "interviews", INTERVIEWS_RESOURCE, "/interviews")
    _crud_routes(router, "reminders", REMINDERS_RESOURCE, "/reminders")
    _crud_routes(router, "capture_candidates", CAPTURE_RESOURCE, "/capture-candidates")
    _crud_routes(router, "form_snapshots", SNAPSHOTS_RESOURCE, "/form-snapshots")
    _crud_routes(router, "documents", DOCUMENTS_RESOURCE, "/documents")

    return router
