"""Application service for Resume Intelligence, Matching, ATS Analysis & Improvements."""

from __future__ import annotations

import hashlib
from typing import Any, Protocol

import structlog
from pydantic import BaseModel, Field

from app.core.clock import utcnow
from app.core.ports import NotFound, UowFactory
from app.modules.ai.api import AIExecutor
from app.modules.job_assistant.api import JA_REPO
from app.modules.job_assistant.domain.ats import (
    ATS_CONFIG_VERSION,
    ATS_DISCLAIMER,
    compute_estimated_ats,
)
from app.modules.job_assistant.domain.improvement import (
    apply_approved_suggestions_to_profile,
    build_deterministic_improvements,
    validate_grounded_suggestions,
)
from app.modules.job_assistant.domain.matching import (
    MATCH_CONFIG_VERSION,
    compute_hybrid_match,
    compute_job_content_hash,
    cosine_similarity,
)
from app.modules.job_assistant.domain.resume_schema import (
    dedupe_skills,
    evaluate_resume_readability,
    extract_deterministic_resume_profile,
    merge_ai_and_deterministic_profile,
)

log = structlog.get_logger("app.ja.resume")


class BlobStorePort(Protocol):
    def save(
        self,
        user_id: str,
        *,
        filename: str,
        content_type: str | None,
        data: bytes,
    ) -> Any: ...

    def read(self, user_id: str, storage_key: str) -> bytes: ...


class DocumentParserPort(Protocol):
    def parse_bytes(self, data: bytes, *, extension: str) -> Any: ...
    def parse_text(self, text: str) -> Any: ...


class DocumentExporterPort(Protocol):
    def to_markdown(
        self, label: str, profile: dict[str, Any], raw_text: str | None = None
    ) -> str: ...
    def to_docx_bytes(
        self, label: str, profile: dict[str, Any], raw_text: str | None = None
    ) -> bytes: ...


class AiResumeExtractOut(BaseModel):
    full_name: str | None = None
    skills: list[str] = Field(default_factory=list)
    technical_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    experience_years: float | None = None
    education: list[Any] = Field(default_factory=list)
    projects: list[Any] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    previous_roles: list[str] = Field(default_factory=list)
    career_summary: str | None = None
    extracted_keywords: list[str] = Field(default_factory=list)


class AiMatchExplanationOut(BaseModel):
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)


class AiImprovementSuggestionItem(BaseModel):
    id: str = ""
    section: str = "experience"
    original_text: str = ""
    suggested_text: str = ""
    rationale: str = ""
    evidence_from_resume: str = ""
    is_gap_only: bool = False


class AiImprovementsOut(BaseModel):
    summary: str = ""
    suggestions: list[AiImprovementSuggestionItem] = Field(default_factory=list)


class ResumeIntelligenceService:
    """Manages resume uploads, versions, parsing, hybrid matching, ATS, and improvements."""

    def __init__(
        self,
        uow: UowFactory,
        blob_store: BlobStorePort,
        parser: DocumentParserPort,
        exporter: DocumentExporterPort,
        *,
        ai_executor: AIExecutor | None = None,
        embeddings: Any | None = None,
        rag_service: Any | None = None,
    ) -> None:
        self._uow = uow
        self._blobs = blob_store
        self._parser = parser
        self._exporter = exporter
        self._ai = ai_executor
        self._embeddings = embeddings
        self._rag = rag_service

    async def _index_resume_rag(
        self, user_id: str, resume_id: str, label: str, profile: dict[str, Any], raw_text: str
    ) -> None:
        if self._rag is None:
            return
        chunks = [
            f"Resume {label}: {profile.get('career_summary') or ''}",
            f"Skills: {', '.join(str(s) for s in (profile.get('skills') or []))}",
            f"Roles: {', '.join(str(r) for r in (profile.get('previous_roles') or []))}",
            raw_text[:2500],
        ]
        try:
            await self._rag.index_document(
                user_id, "ja.resumes", resume_id, [c for c in chunks if c.strip()]
            )
        except Exception as err:
            log.debug("ja.resume.rag_skipped", error=type(err).__name__)

    async def _enrich_resume_with_ai(
        self, user_id: str, raw_text: str, deterministic: dict[str, Any]
    ) -> tuple[dict[str, Any], str]:
        if self._ai is None or len(raw_text.strip()) < 40:
            return deterministic, "deterministic"
        try:
            run = await self._ai.run(
                "job_assistant.parse_resume",
                user_id=user_id,
                variables={"resume_text": raw_text[:10_000]},
                consent=True,
            )
            parsed = AiResumeExtractOut.model_validate(dict(run.output))
            merged = merge_ai_and_deterministic_profile(
                deterministic, parsed.model_dump(), raw_text
            )
            return merged, f"ai:{run.model}"
        except Exception as err:
            log.warning("ja.resume.ai_parse_fallback", error=type(err).__name__)
            return deterministic, "deterministic_fallback"

    async def upload_resume(
        self,
        user_id: str,
        *,
        label: str,
        filename: str,
        content_type: str | None,
        data: bytes,
        is_default: bool = False,
        run_ai: bool = True,
    ) -> dict[str, Any]:
        stored = self._blobs.save(user_id, filename=filename, content_type=content_type, data=data)
        parsed_doc = self._parser.parse_bytes(data, extension=stored.extension)
        profile = parsed_doc.deterministic_profile
        parse_source = "deterministic"
        if run_ai:
            profile, parse_source = await self._enrich_resume_with_ai(
                user_id, parsed_doc.raw_text, parsed_doc.deterministic_profile
            )
        profile["parse_source"] = parse_source
        parse_status = "parsed" if parsed_doc.raw_text.strip() else "low_text"
        async with self._uow() as work:
            created = await work.repo(JA_REPO).create_resume_with_version(
                user_id,
                label=label.strip() or stored.original_filename,
                is_default=is_default,
                parse_status=parse_status,
                source_filename=stored.original_filename,
                mime_type=stored.mime_type,
                version_data={
                    "storage_key": stored.storage_key,
                    "original_filename": stored.original_filename,
                    "mime_type": stored.mime_type,
                    "file_size_bytes": stored.file_size_bytes,
                    "sha256_hash": stored.sha256_hash,
                    "raw_text": parsed_doc.raw_text,
                    "structured_profile": profile,
                    "readability_report": parsed_doc.readability_report,
                    "source_kind": "uploaded",
                },
            )
            await work.commit()
        await self._index_resume_rag(
            user_id, str(created["id"]), str(created["label"]), profile, parsed_doc.raw_text
        )
        return created

    async def analyze_resume(
        self,
        user_id: str,
        *,
        resume_id: str | None = None,
        raw_text: str | None = None,
        label: str | None = None,
    ) -> dict[str, Any]:
        """Analyze an existing resume or ad-hoc pasted text into a structured version."""
        if resume_id:
            async with self._uow() as work:
                detail = await work.repo(JA_REPO).get_resume_detail(user_id, resume_id)
            if detail is None:
                raise NotFound("resume")
            active = detail.get("active_version") or {}
            text = (raw_text if raw_text is not None else str(active.get("raw_text") or "")).strip()
            if not text and isinstance(detail.get("parsed"), dict):
                text = str(
                    detail["parsed"].get("summary") or detail["parsed"].get("career_summary") or ""
                )
            parsed_doc = self._parser.parse_text(text)
            profile, parse_source = await self._enrich_resume_with_ai(
                user_id, text, parsed_doc.deterministic_profile
            )
            profile["parse_source"] = parse_source
            readability = active.get("readability_report") or parsed_doc.readability_report
            async with self._uow() as work:
                await work.repo(JA_REPO).add_resume_version(
                    user_id,
                    resume_id,
                    version_data={
                        "storage_key": active.get("storage_key"),
                        "original_filename": active.get("original_filename"),
                        "mime_type": active.get("mime_type"),
                        "file_size_bytes": active.get("file_size_bytes"),
                        "sha256_hash": hashlib.sha256(text.encode("utf-8")).hexdigest(),
                        "raw_text": text,
                        "structured_profile": profile,
                        "readability_report": readability,
                        "source_kind": "edited",
                    },
                    set_active=True,
                    parse_status="parsed",
                )
                updated = await work.repo(JA_REPO).get_resume_detail(user_id, resume_id)
                await work.commit()
            await self._index_resume_rag(user_id, resume_id, str(detail["label"]), profile, text)
            return updated or detail

        # Create a new text-backed resume and analyze it
        text = (raw_text or "").strip()
        parsed_doc = self._parser.parse_text(text)
        profile, parse_source = await self._enrich_resume_with_ai(
            user_id, text, parsed_doc.deterministic_profile
        )
        profile["parse_source"] = parse_source
        async with self._uow() as work:
            created = await work.repo(JA_REPO).create_resume_with_version(
                user_id,
                label=(label or "Pasted Resume").strip()[:120],
                is_default=False,
                parse_status="parsed" if text else "empty",
                source_filename=None,
                mime_type="text/plain",
                version_data={
                    "sha256_hash": hashlib.sha256(text.encode("utf-8")).hexdigest(),
                    "raw_text": text,
                    "structured_profile": profile,
                    "readability_report": parsed_doc.readability_report,
                    "source_kind": "uploaded",
                },
            )
            await work.commit()
        await self._index_resume_rag(
            user_id, str(created["id"]), str(created["label"]), profile, text
        )
        return created

    async def update_resume_profile(
        self,
        user_id: str,
        resume_id: str,
        patch: dict[str, Any],
    ) -> dict[str, Any]:
        """Allow user to edit extracted fields; creates a new version preserving original."""
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            detail = await repo.get_resume_detail(user_id, resume_id)
            if detail is None:
                raise NotFound("resume")
            active = detail.get("active_version") or {}
            profile = dict(active.get("structured_profile") or detail.get("parsed") or {})
            for key, value in patch.items():
                if key in (
                    "full_name",
                    "email",
                    "phone",
                    "links",
                    "skills",
                    "technical_skills",
                    "soft_skills",
                    "experience_years",
                    "education",
                    "projects",
                    "certifications",
                    "previous_roles",
                    "employment_history",
                    "achievements",
                    "career_summary",
                    "extracted_keywords",
                ):
                    profile[key] = value
            if "technical_skills" in patch or "soft_skills" in patch or "skills" in patch:
                tech = dedupe_skills([str(s) for s in (profile.get("technical_skills") or [])])
                soft = dedupe_skills([str(s) for s in (profile.get("soft_skills") or [])])
                all_s = dedupe_skills([str(s) for s in (profile.get("skills") or [])] + tech + soft)
                profile["technical_skills"] = tech
                profile["soft_skills"] = soft
                profile["skills"] = all_s

            raw_text = str(patch.get("raw_text") or active.get("raw_text") or "")
            if not raw_text:
                raw_text = self._exporter.to_markdown(str(detail["label"]), profile)
            readability = active.get("readability_report") or evaluate_resume_readability(raw_text)
            await repo.add_resume_version(
                user_id,
                resume_id,
                version_data={
                    "storage_key": active.get("storage_key"),
                    "original_filename": active.get("original_filename"),
                    "mime_type": active.get("mime_type"),
                    "file_size_bytes": active.get("file_size_bytes"),
                    "sha256_hash": hashlib.sha256(raw_text.encode("utf-8")).hexdigest(),
                    "raw_text": raw_text,
                    "structured_profile": profile,
                    "readability_report": readability,
                    "source_kind": "edited",
                },
                set_active=True,
                parse_status="parsed",
            )
            updated = await repo.get_resume_detail(user_id, resume_id)
            await work.commit()
        await self._index_resume_rag(user_id, resume_id, str(detail["label"]), profile, raw_text)
        return updated or detail

    async def list_resumes(self, user_id: str) -> list[dict[str, Any]]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).list_resumes_detailed(user_id)

    async def get_resume(self, user_id: str, resume_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            detail = await work.repo(JA_REPO).get_resume_detail(user_id, resume_id)
        if detail is None:
            raise NotFound("resume")
        return detail

    async def list_versions(self, user_id: str, resume_id: str) -> list[dict[str, Any]]:
        async with self._uow() as work:
            detail = await work.repo(JA_REPO).get_resume_detail(user_id, resume_id)
            if detail is None:
                raise NotFound("resume")
            return await work.repo(JA_REPO).list_resume_versions(user_id, resume_id)

    async def set_default_resume(self, user_id: str, resume_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            updated = await work.repo(JA_REPO).set_default_resume(user_id, resume_id)
            await work.commit()
        return updated

    async def export_version(
        self, user_id: str, resume_id: str, version_id: str, *, fmt: str = "docx"
    ) -> tuple[bytes, str, str]:
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            detail = await repo.get_resume_detail(user_id, resume_id)
            if detail is None:
                raise NotFound("resume")
            version = await repo.get_resume_version(user_id, resume_id, version_id)
        if version is None:
            raise NotFound("resume version")

        safe_base = (
            "".join(
                ch if ch.isalnum() or ch in ("-", "_") else "_"
                for ch in str(detail.get("label") or "resume")
            ).strip("_")
            or "resume"
        )
        ver_num = int(version.get("version_number") or 1)

        if fmt == "original":
            key = version.get("storage_key")
            if not key:
                raise NotFound("original file")
            raw_bytes = self._blobs.read(user_id, str(key))
            mime = str(version.get("mime_type") or "application/octet-stream")
            fname = str(version.get("original_filename") or f"{safe_base}_v{ver_num}.bin")
            return raw_bytes, mime, fname

        profile = dict(version.get("structured_profile") or {})
        raw_text = version.get("raw_text")
        if fmt == "md":
            md = self._exporter.to_markdown(str(detail["label"]), profile, raw_text)
            return md.encode("utf-8"), "text/markdown; charset=utf-8", f"{safe_base}_v{ver_num}.md"
        if fmt == "json":
            import json

            payload = json.dumps(profile, indent=2, ensure_ascii=False).encode("utf-8")
            return payload, "application/json", f"{safe_base}_v{ver_num}.json"

        docx_bytes = self._exporter.to_docx_bytes(str(detail["label"]), profile, raw_text)
        return (
            docx_bytes,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            f"{safe_base}_v{ver_num}.docx",
        )

    async def get_active_resume_context(
        self, user_id: str, *, resume_id: str | None = None
    ) -> dict[str, Any] | None:
        """Public port method used by discovery to fetch user's active/selected resume profile."""
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            detail = (
                await repo.get_resume_detail(user_id, resume_id)
                if resume_id
                else await repo.get_default_resume_detail(user_id)
            )
        if detail is None:
            return None
        active = detail.get("active_version") or {}
        profile = dict(active.get("structured_profile") or detail.get("parsed") or {})
        raw_text = str(active.get("raw_text") or profile.get("summary") or "")
        if not profile.get("skills") and raw_text:
            profile = extract_deterministic_resume_profile(raw_text)
        readability = active.get("readability_report") or evaluate_resume_readability(raw_text)
        return {
            "resume_id": str(detail["id"]),
            "resume_version_id": str(active.get("id") or detail["id"]),
            "version_number": int(active.get("version_number") or 1),
            "label": str(detail.get("label") or "Resume"),
            "parse_status": str(detail.get("parse_status") or "parsed"),
            "structured_profile": profile,
            "raw_text": raw_text,
            "readability_report": readability,
        }

    async def _semantic_similarity(self, text_a: str, text_b: str) -> float | None:
        if self._embeddings is None or not text_a.strip() or not text_b.strip():
            return None
        try:
            vectors = await self._embeddings.embed([text_a[:2500], text_b[:2500]])
            if isinstance(vectors, list) and len(vectors) == 2:
                return cosine_similarity(list(vectors[0]), list(vectors[1]))
        except Exception:
            return None
        return None

    async def evaluate_job_against_resume(
        self,
        user_id: str,
        *,
        job_ref_id: str,
        job_source_kind: str,
        job_payload: dict[str, Any],
        resume_id: str | None = None,
        weights: dict[str, float] | None = None,
        user_preferences: dict[str, Any] | None = None,
        use_ai_explanation: bool = True,
    ) -> dict[str, Any]:
        ctx = await self.get_active_resume_context(user_id, resume_id=resume_id)
        if ctx is None:
            raise NotFound("resume")

        content_hash = compute_job_content_hash(job_payload)
        model_ver = "ollama" if (use_ai_explanation and self._ai is not None) else "deterministic"

        async with self._uow() as work:
            cached = await work.repo(JA_REPO).get_cached_match(
                user_id,
                resume_version_id=ctx["resume_version_id"],
                job_content_hash=content_hash,
                config_version=MATCH_CONFIG_VERSION,
                model_version=model_ver,
            )
        if cached is not None:
            cached["from_cache"] = True
            return cached

        job_desc = str(
            job_payload.get("job_description")
            or job_payload.get("description_clean")
            or job_payload.get("description_raw")
            or ""
        )
        sem = await self._semantic_similarity(ctx["raw_text"], job_desc)
        result = compute_hybrid_match(
            resume_profile=ctx["structured_profile"],
            resume_raw_text=ctx["raw_text"],
            job=job_payload,
            weights=weights,
            user_preferences=user_preferences,
            semantic_similarity=sem,
        )

        explanation_source = "deterministic"
        actual_model = "deterministic"
        if use_ai_explanation and self._ai is not None and job_desc:
            try:
                run = await self._ai.run(
                    "job_assistant.explain_match",
                    user_id=user_id,
                    variables={
                        "job_title": str(
                            job_payload.get("job_title") or job_payload.get("title") or ""
                        )[:200],
                        "job_description": job_desc[:5000],
                        "resume_skills": ", ".join(ctx["structured_profile"].get("skills") or []),
                        "resume_summary": str(
                            ctx["structured_profile"].get("career_summary") or ""
                        )[:1200],
                        "deterministic_score": result["job_match_score"],
                        "matching_skills": ", ".join(result["matching_skills"]),
                        "missing_skills": ", ".join(result["missing_skills"]),
                    },
                    consent=True,
                )
                ai_exp = AiMatchExplanationOut.model_validate(dict(run.output))
                if ai_exp.strengths:
                    result["strengths"] = ai_exp.strengths[:6]
                if ai_exp.weaknesses:
                    result["weaknesses"] = ai_exp.weaknesses[:6]
                if ai_exp.recommendations:
                    result["recommendations"] = ai_exp.recommendations[:6]
                explanation_source = f"ai:{run.model}"
                actual_model = model_ver
            except Exception as err:
                log.debug("ja.match.ai_explain_fallback", error=type(err).__name__)
                actual_model = "deterministic"

        save_payload = {
            "job_ref_id": job_ref_id,
            "job_source_kind": job_source_kind,
            "resume_id": ctx["resume_id"],
            "resume_version_id": ctx["resume_version_id"],
            "job_content_hash": content_hash,
            "config_version": MATCH_CONFIG_VERSION,
            "model_version": actual_model,
            "job_match_score": result["job_match_score"],
            "match_band": result["match_band"],
            "dimension_scores": result["dimension_scores"],
            "weights_used": result["weights_used"],
            "unknown_dimensions": result["unknown_dimensions"],
            "matching_skills": result["matching_skills"],
            "partial_skills": result["partial_skills"],
            "missing_skills": result["missing_skills"],
            "matching_experience": result["matching_experience"],
            "experience_gap": result["experience_gap"],
            "education_compatibility": result["education_compatibility"],
            "location_compatibility": result["location_compatibility"],
            "strengths": result["strengths"],
            "weaknesses": result["weaknesses"],
            "recommendations": result["recommendations"],
            "evidence_map": result["evidence_map"],
            "explanation_source": explanation_source,
            "analyzed_at": utcnow(),
        }
        async with self._uow() as work:
            saved = await work.repo(JA_REPO).save_match_analysis(user_id, save_payload)
            await work.commit()
        saved["from_cache"] = False
        return saved

    async def evaluate_ats_against_resume(
        self,
        user_id: str,
        *,
        job_ref_id: str,
        job_payload: dict[str, Any],
        resume_id: str | None = None,
        match_result: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        ctx = await self.get_active_resume_context(user_id, resume_id=resume_id)
        if ctx is None:
            raise NotFound("resume")

        content_hash = compute_job_content_hash(job_payload)
        async with self._uow() as work:
            cached = await work.repo(JA_REPO).get_cached_ats(
                user_id,
                resume_version_id=ctx["resume_version_id"],
                job_content_hash=content_hash,
                config_version=ATS_CONFIG_VERSION,
                model_version="deterministic",
            )
        if cached is not None:
            cached["from_cache"] = True
            cached["disclaimer"] = ATS_DISCLAIMER
            return cached

        effective_match = match_result
        if effective_match is None:
            effective_match = await self.evaluate_job_against_resume(
                user_id,
                job_ref_id=job_ref_id,
                job_source_kind="ja_job",
                job_payload=job_payload,
                resume_id=ctx["resume_id"],
                use_ai_explanation=False,
            )

        ats = compute_estimated_ats(
            resume_profile=ctx["structured_profile"],
            resume_raw_text=ctx["raw_text"],
            readability_report=ctx["readability_report"],
            job=job_payload,
            match_result=effective_match,
        )
        save_payload = {
            "job_ref_id": job_ref_id,
            "resume_id": ctx["resume_id"],
            "resume_version_id": ctx["resume_version_id"],
            "job_content_hash": content_hash,
            "config_version": ATS_CONFIG_VERSION,
            "model_version": "deterministic",
            "job_match_score": ats["job_match_score"],
            "required_keyword_coverage": ats["required_keyword_coverage"],
            "preferred_keyword_coverage": ats["preferred_keyword_coverage"],
            "experience_match": ats["experience_match"],
            "education_match": ats["education_match"],
            "resume_readability": ats["resume_readability"],
            "estimated_ats_compatibility": ats["estimated_ats_compatibility"],
            "missing_keywords": ats["missing_keywords"],
            "matched_keywords": ats["matched_keywords"],
            "formatting_risks": ats["formatting_risks"],
            "section_completeness": ats["section_completeness"],
            "strengths": ats["strengths"],
            "weaknesses": ats["weaknesses"],
            "recommendations": ats["recommendations"],
            "formula_breakdown": ats["formula_breakdown"],
            "analyzed_at": utcnow(),
        }
        async with self._uow() as work:
            saved = await work.repo(JA_REPO).save_ats_analysis(user_id, save_payload)
            await work.commit()
        saved["from_cache"] = False
        saved["disclaimer"] = ATS_DISCLAIMER
        return saved

    async def generate_improvements(
        self,
        user_id: str,
        *,
        job_ref_id: str,
        job_payload: dict[str, Any],
        resume_id: str | None = None,
    ) -> dict[str, Any]:
        ctx = await self.get_active_resume_context(user_id, resume_id=resume_id)
        if ctx is None:
            raise NotFound("resume")

        match = await self.evaluate_job_against_resume(
            user_id,
            job_ref_id=job_ref_id,
            job_source_kind="ja_job",
            job_payload=job_payload,
            resume_id=ctx["resume_id"],
            use_ai_explanation=False,
        )
        ats = await self.evaluate_ats_against_resume(
            user_id,
            job_ref_id=job_ref_id,
            job_payload=job_payload,
            resume_id=ctx["resume_id"],
            match_result=match,
        )

        job_title = str(job_payload.get("job_title") or job_payload.get("title") or "Target Role")
        company_name = job_payload.get("company_name")
        job_desc = str(
            job_payload.get("job_description")
            or job_payload.get("description_clean")
            or job_payload.get("description_raw")
            or ""
        )

        summary, suggestions = build_deterministic_improvements(
            resume_profile=ctx["structured_profile"],
            resume_raw_text=ctx["raw_text"],
            job=job_payload,
            match_result=match,
            ats_result=ats,
        )
        model_ver = "deterministic"

        if self._ai is not None and job_desc and ctx["raw_text"]:
            try:
                run = await self._ai.run(
                    "job_assistant.improve_resume",
                    user_id=user_id,
                    variables={
                        "job_title": job_title[:200],
                        "job_description": job_desc[:5000],
                        "resume_text": ctx["raw_text"][:6000],
                        "missing_skills": ", ".join(match.get("missing_skills") or []),
                        "missing_keywords": ", ".join(ats.get("missing_keywords") or []),
                    },
                    consent=True,
                )
                ai_out = AiImprovementsOut.model_validate(dict(run.output))
                raw_sugs = [s.model_dump() for s in ai_out.suggestions]
                grounded = validate_grounded_suggestions(
                    raw_sugs,
                    resume_raw_text=ctx["raw_text"],
                    resume_profile=ctx["structured_profile"],
                )
                if grounded:
                    suggestions = grounded
                    summary = ai_out.summary or summary
                    model_ver = f"ai:{run.model}"
            except Exception as err:
                log.warning("ja.resume.ai_improve_fallback", error=type(err).__name__)

        async with self._uow() as work:
            saved = await work.repo(JA_REPO).create_improvement(
                user_id,
                {
                    "resume_id": ctx["resume_id"],
                    "resume_version_id": ctx["resume_version_id"],
                    "job_ref_id": job_ref_id,
                    "job_title": job_title[:240],
                    "company_name": str(company_name)[:160] if company_name else None,
                    "suggestions": suggestions,
                    "summary": summary,
                    "status": "draft",
                    "model_version": model_ver,
                },
            )
            await work.commit()
        return saved

    async def apply_improvements(
        self,
        user_id: str,
        improvement_id: str,
        *,
        decisions: list[dict[str, Any]],
        activate_new_version: bool = True,
    ) -> dict[str, Any]:
        """Apply only user-approved edits into a new tailored version; original is untouched."""
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            imp = await repo.get_improvement(user_id, improvement_id)
            if imp is None:
                raise NotFound("resume improvement")

            resume_id = str(imp["resume_id"])
            base_ver = await repo.get_resume_version(
                user_id, resume_id, str(imp["resume_version_id"])
            )
            if base_ver is None:
                raise NotFound("resume version")

            decision_map = {str(d.get("id")): d for d in decisions if isinstance(d, dict)}
            approved_items: list[dict[str, Any]] = []
            updated_suggestions: list[dict[str, Any]] = []
            for sug in list(imp.get("suggestions") or []):
                sid = str(sug.get("id"))
                choice = decision_map.get(sid)
                merged_sug = dict(sug)
                if choice is not None:
                    action = str(choice.get("decision") or "rejected")
                    merged_sug["decision"] = action
                    if choice.get("edited_text"):
                        merged_sug["edited_text"] = str(choice["edited_text"])
                    if action == "accepted":
                        approved_items.append(merged_sug)
                updated_suggestions.append(merged_sug)

            if not approved_items:
                await repo.update_improvement(
                    user_id,
                    improvement_id,
                    {"suggestions": updated_suggestions, "status": "dismissed"},
                )
                await work.commit()
                return {
                    "improvement_id": improvement_id,
                    "status": "dismissed",
                    "created_version": None,
                }

            new_profile, new_raw_text = apply_approved_suggestions_to_profile(
                dict(base_ver.get("structured_profile") or {}),
                str(base_ver.get("raw_text") or ""),
                approved_items,
            )
            new_readability = evaluate_resume_readability(new_raw_text)
            new_version = await repo.add_resume_version(
                user_id,
                resume_id,
                version_data={
                    "parent_version_id": base_ver["id"],
                    "storage_key": None,  # Never overwrite original uploaded binary
                    "original_filename": base_ver.get("original_filename"),
                    "mime_type": "text/markdown",
                    "file_size_bytes": len(new_raw_text.encode("utf-8")),
                    "sha256_hash": hashlib.sha256(new_raw_text.encode("utf-8")).hexdigest(),
                    "raw_text": new_raw_text,
                    "structured_profile": new_profile,
                    "readability_report": new_readability,
                    "source_kind": "tailored",
                    "tailored_for_job_id": imp.get("job_ref_id"),
                },
                set_active=activate_new_version,
                parse_status="parsed",
            )
            await repo.update_improvement(
                user_id,
                improvement_id,
                {
                    "suggestions": updated_suggestions,
                    "status": "applied",
                    "applied_version_id": new_version["id"],
                },
            )
            await work.commit()
        return {
            "improvement_id": improvement_id,
            "status": "applied",
            "created_version": new_version,
            "original_version_preserved": str(base_ver["id"]),
        }
