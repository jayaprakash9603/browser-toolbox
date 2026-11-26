"""HTTP endpoints for Profile CRUD, Resume Intelligence, Matching, ATS & Improvements."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from pydantic import BaseModel, Field

from app.core.container import ServiceKey, inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import not_found, unprocessable
from app.core.ports import NotFound
from app.modules.job_assistant.adapters.inbound.http import JA_SERVICE
from app.modules.job_assistant.adapters.outbound.resume_storage import ResumeFileValidationError
from app.modules.job_assistant.application.resume_service import ResumeIntelligenceService
from app.modules.job_assistant.application.service import JobAssistantService

JA_RESUME_SERVICE = ServiceKey[ResumeIntelligenceService]("job_assistant.resume_service")
ResumeSvc = Annotated[ResumeIntelligenceService, Depends(inject(JA_RESUME_SERVICE))]
AssistantSvc = Annotated[JobAssistantService, Depends(inject(JA_SERVICE))]


class ProfileUpdateIn(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)
    headline: str | None = Field(default=None, max_length=240)
    email: str | None = Field(default=None, max_length=320)
    phone: str | None = Field(default=None, max_length=40)
    location: str | None = Field(default=None, max_length=160)
    linkedin_url: str | None = Field(default=None, max_length=500)
    github_url: str | None = Field(default=None, max_length=500)
    portfolio_url: str | None = Field(default=None, max_length=500)
    work_authorization: str | None = Field(default=None, max_length=120)
    notice_period_days: int | None = Field(default=None, ge=0, le=365)
    years_experience: int | None = Field(default=None, ge=0, le=60)
    remote_preference: str | None = Field(default=None, max_length=32)
    willing_to_relocate: bool | None = None
    default_resume_id: str | None = None
    extra: dict[str, Any] | None = None
    experiences: list[dict[str, Any]] | None = None
    educations: list[dict[str, Any]] | None = None
    skills: list[Any] | None = None


class AnalyzeResumeIn(BaseModel):
    resume_id: str | None = None
    raw_text: str | None = None
    label: str | None = Field(default=None, max_length=120)


class ResumeProfilePatchIn(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    email: str | None = Field(default=None, max_length=320)
    phone: str | None = Field(default=None, max_length=40)
    links: list[str] | None = None
    skills: list[str] | None = None
    technical_skills: list[str] | None = None
    soft_skills: list[str] | None = None
    experience_years: float | None = Field(default=None, ge=0, le=60)
    education: list[Any] | None = None
    projects: list[Any] | None = None
    certifications: list[str] | None = None
    previous_roles: list[str] | None = None
    employment_history: list[Any] | None = None
    achievements: list[str] | None = None
    career_summary: str | None = None
    extracted_keywords: list[str] | None = None
    raw_text: str | None = None


class JobEvaluationIn(BaseModel):
    resume_id: str | None = None
    job_source_kind: str = Field(default="ja_job", max_length=24)
    job_payload: dict[str, Any] | None = None
    weights: dict[str, float] | None = None
    user_preferences: dict[str, Any] | None = None
    use_ai_explanation: bool = True


class ImprovementDecisionIn(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    decision: Literal["accepted", "rejected", "pending"]
    edited_text: str | None = None


class ApplyImprovementsIn(BaseModel):
    decisions: list[ImprovementDecisionIn] = Field(default_factory=list)
    activate_new_version: bool = True


async def _resolve_job_payload(
    user_id: str,
    job_id: str,
    inline_payload: dict[str, Any] | None,
    assistant: JobAssistantService,
) -> dict[str, Any]:
    if inline_payload:
        return dict(inline_payload)
    try:
        return await assistant.get_job(user_id, job_id)
    except NotFound as error:
        raise not_found("Job") from error


def build_resume_router() -> APIRouter:
    router = APIRouter(tags=["job-assistant-resume"])

    @router.get(
        "/profile",
        operation_id="jaGetProfile",
        openapi_extra=AUTHENTICATED,
    )
    async def get_profile(principal: CurrentPrincipal, service: AssistantSvc) -> dict[str, Any]:
        return await service.get_profile(principal.user_id)

    @router.put(
        "/profile",
        operation_id="jaUpdateProfile",
        openapi_extra=AUTHENTICATED,
    )
    async def update_profile(
        payload: ProfileUpdateIn, principal: CurrentPrincipal, service: AssistantSvc
    ) -> dict[str, Any]:
        return await service.update_profile(
            principal.user_id, payload.model_dump(exclude_unset=True)
        )

    @router.get(
        "/jobs/{job_id}",
        operation_id="jaGetJob",
        openapi_extra=AUTHENTICATED,
    )
    async def get_job(
        job_id: str, principal: CurrentPrincipal, service: AssistantSvc
    ) -> dict[str, Any]:
        try:
            return await service.get_job(principal.user_id, job_id)
        except NotFound as error:
            raise not_found("Job") from error

    @router.get(
        "/resumes/detailed",
        operation_id="jaListResumesDetailed",
        openapi_extra=AUTHENTICATED,
    )
    async def list_resumes_detailed(
        principal: CurrentPrincipal, resume_svc: ResumeSvc
    ) -> list[dict[str, Any]]:
        return await resume_svc.list_resumes(principal.user_id)

    @router.post(
        "/resumes/upload",
        status_code=status.HTTP_201_CREATED,
        operation_id="jaUploadResume",
        openapi_extra=AUTHENTICATED,
    )
    async def upload_resume(
        principal: CurrentPrincipal,
        resume_svc: ResumeSvc,
        file: Annotated[UploadFile, File(...)],
        label: Annotated[str, Form()] = "",
        is_default: Annotated[bool, Form()] = False,
        run_ai: Annotated[bool, Form()] = True,
    ) -> dict[str, Any]:
        data = await file.read()
        try:
            return await resume_svc.upload_resume(
                principal.user_id,
                label=label or (file.filename or "Uploaded Resume"),
                filename=file.filename or "resume.pdf",
                content_type=file.content_type,
                data=data,
                is_default=is_default,
                run_ai=run_ai,
            )
        except ResumeFileValidationError as error:
            raise unprocessable("job_assistant.invalid_resume_file", str(error)) from error

    @router.post(
        "/resumes/analyze",
        operation_id="jaAnalyzeResume",
        openapi_extra=AUTHENTICATED,
    )
    async def analyze_resume(
        payload: AnalyzeResumeIn,
        principal: CurrentPrincipal,
        resume_svc: ResumeSvc,
    ) -> dict[str, Any]:
        try:
            return await resume_svc.analyze_resume(
                principal.user_id,
                resume_id=payload.resume_id,
                raw_text=payload.raw_text,
                label=payload.label,
            )
        except NotFound as error:
            raise not_found("Resume") from error

    @router.get(
        "/resumes/improvements",
        operation_id="jaListResumeImprovements",
        openapi_extra=AUTHENTICATED,
    )
    async def list_improvements(
        principal: CurrentPrincipal,
        resume_svc: ResumeSvc,
        resume_id: Annotated[str | None, Query()] = None,
        job_ref_id: Annotated[str | None, Query()] = None,
    ) -> list[dict[str, Any]]:
        async with resume_svc._uow() as work:
            from app.modules.job_assistant.api import JA_REPO

            return await work.repo(JA_REPO).list_improvements(
                principal.user_id, resume_id=resume_id, job_ref_id=job_ref_id
            )

    @router.post(
        "/resumes/match/{job_id}",
        operation_id="jaMatchResumeToJob",
        openapi_extra=AUTHENTICATED,
    )
    async def match_resume_to_job(
        job_id: str,
        payload: JobEvaluationIn,
        principal: CurrentPrincipal,
        resume_svc: ResumeSvc,
        assistant: AssistantSvc,
    ) -> dict[str, Any]:
        job_data = await _resolve_job_payload(
            principal.user_id, job_id, payload.job_payload, assistant
        )
        try:
            return await resume_svc.evaluate_job_against_resume(
                principal.user_id,
                job_ref_id=job_id,
                job_source_kind=payload.job_source_kind,
                job_payload=job_data,
                resume_id=payload.resume_id,
                weights=payload.weights,
                user_preferences=payload.user_preferences,
                use_ai_explanation=payload.use_ai_explanation,
            )
        except NotFound as error:
            raise not_found(str(error)) from error

    @router.post(
        "/resumes/ats-analysis/{job_id}",
        operation_id="jaAtsAnalysisForJob",
        openapi_extra=AUTHENTICATED,
    )
    async def ats_analysis_for_job(
        job_id: str,
        payload: JobEvaluationIn,
        principal: CurrentPrincipal,
        resume_svc: ResumeSvc,
        assistant: AssistantSvc,
    ) -> dict[str, Any]:
        job_data = await _resolve_job_payload(
            principal.user_id, job_id, payload.job_payload, assistant
        )
        try:
            return await resume_svc.evaluate_ats_against_resume(
                principal.user_id,
                job_ref_id=job_id,
                job_payload=job_data,
                resume_id=payload.resume_id,
            )
        except NotFound as error:
            raise not_found(str(error)) from error

    @router.post(
        "/resumes/improve/{job_id}",
        operation_id="jaImproveResumeForJob",
        openapi_extra=AUTHENTICATED,
    )
    async def improve_resume_for_job(
        job_id: str,
        payload: JobEvaluationIn,
        principal: CurrentPrincipal,
        resume_svc: ResumeSvc,
        assistant: AssistantSvc,
    ) -> dict[str, Any]:
        job_data = await _resolve_job_payload(
            principal.user_id, job_id, payload.job_payload, assistant
        )
        try:
            return await resume_svc.generate_improvements(
                principal.user_id,
                job_ref_id=job_id,
                job_payload=job_data,
                resume_id=payload.resume_id,
            )
        except NotFound as error:
            raise not_found(str(error)) from error

    @router.post(
        "/resumes/improve/{improvement_id}/apply",
        operation_id="jaApplyResumeImprovements",
        openapi_extra=AUTHENTICATED,
    )
    async def apply_resume_improvements(
        improvement_id: str,
        payload: ApplyImprovementsIn,
        principal: CurrentPrincipal,
        resume_svc: ResumeSvc,
    ) -> dict[str, Any]:
        try:
            return await resume_svc.apply_improvements(
                principal.user_id,
                improvement_id,
                decisions=[d.model_dump() for d in payload.decisions],
                activate_new_version=payload.activate_new_version,
            )
        except NotFound as error:
            raise not_found(str(error)) from error

    @router.get(
        "/resumes/{resume_id}/detail",
        operation_id="jaGetResumeDetail",
        openapi_extra=AUTHENTICATED,
    )
    async def get_resume_detail(
        resume_id: str, principal: CurrentPrincipal, resume_svc: ResumeSvc
    ) -> dict[str, Any]:
        try:
            return await resume_svc.get_resume(principal.user_id, resume_id)
        except NotFound as error:
            raise not_found("Resume") from error

    @router.get(
        "/resumes/{resume_id}/versions",
        operation_id="jaListResumeVersions",
        openapi_extra=AUTHENTICATED,
    )
    async def list_resume_versions(
        resume_id: str, principal: CurrentPrincipal, resume_svc: ResumeSvc
    ) -> list[dict[str, Any]]:
        try:
            return await resume_svc.list_versions(principal.user_id, resume_id)
        except NotFound as error:
            raise not_found("Resume") from error

    @router.patch(
        "/resumes/{resume_id}/profile",
        operation_id="jaUpdateResumeProfile",
        openapi_extra=AUTHENTICATED,
    )
    async def patch_resume_profile(
        resume_id: str,
        payload: ResumeProfilePatchIn,
        principal: CurrentPrincipal,
        resume_svc: ResumeSvc,
    ) -> dict[str, Any]:
        try:
            return await resume_svc.update_resume_profile(
                principal.user_id, resume_id, payload.model_dump(exclude_unset=True)
            )
        except NotFound as error:
            raise not_found("Resume") from error

    @router.post(
        "/resumes/{resume_id}/default",
        operation_id="jaSetDefaultResume",
        openapi_extra=AUTHENTICATED,
    )
    async def set_default_resume(
        resume_id: str, principal: CurrentPrincipal, resume_svc: ResumeSvc
    ) -> dict[str, Any]:
        try:
            return await resume_svc.set_default_resume(principal.user_id, resume_id)
        except NotFound as error:
            raise not_found("Resume") from error

    @router.get(
        "/resumes/{resume_id}/versions/{version_id}/export",
        operation_id="jaExportResumeVersion",
        openapi_extra=AUTHENTICATED,
    )
    async def export_resume_version(
        resume_id: str,
        version_id: str,
        principal: CurrentPrincipal,
        resume_svc: ResumeSvc,
        fmt: Annotated[Literal["docx", "md", "json", "original"], Query(alias="format")] = "docx",
    ) -> Response:
        try:
            content, media_type, filename = await resume_svc.export_version(
                principal.user_id, resume_id, version_id, fmt=fmt
            )
        except (NotFound, FileNotFoundError) as error:
            raise not_found("Resume export") from error
        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    return router
