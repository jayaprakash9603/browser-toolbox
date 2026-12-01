from __future__ import annotations

from datetime import datetime
from typing import Any, ClassVar

from sqlalchemy import Boolean, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import (
    ID_LENGTH,
    Base,
    EntityMixin,
    IdMixin,
    JsonType,
    TimestampMixin,
    UserOwnedMixin,
    UTCDateTime,
    id_column,
)


class JaBase(Base):
    __abstract__ = True
    __owner__: ClassVar[str] = "job_assistant"


class JaEntity(EntityMixin, UserOwnedMixin, JaBase):
    __abstract__ = True


class JaProfileRow(JaEntity):
    __tablename__ = "ja_profiles"

    display_name: Mapped[str | None] = mapped_column(String(120))
    headline: Mapped[str | None] = mapped_column(String(240))
    email: Mapped[str | None] = mapped_column(String(320))
    phone: Mapped[str | None] = mapped_column(String(40))
    location: Mapped[str | None] = mapped_column(String(160))
    linkedin_url: Mapped[str | None] = mapped_column(String(500))
    github_url: Mapped[str | None] = mapped_column(String(500))
    portfolio_url: Mapped[str | None] = mapped_column(String(500))
    work_authorization: Mapped[str | None] = mapped_column(String(120))
    notice_period_days: Mapped[int | None] = mapped_column(Integer)
    years_experience: Mapped[int | None] = mapped_column(Integer)
    remote_preference: Mapped[str | None] = mapped_column(String(32))
    willing_to_relocate: Mapped[bool | None] = mapped_column(Boolean)
    default_resume_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    extra: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)


class JaProfileExperienceRow(JaBase, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_profile_experiences"

    id: Mapped[str] = id_column(primary_key=True)
    profile_id: Mapped[str] = mapped_column(
        String(ID_LENGTH), ForeignKey("ja_profiles.id", ondelete="CASCADE"), nullable=False
    )
    company: Mapped[str] = mapped_column(String(160), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    location: Mapped[str | None] = mapped_column(String(160))
    started_on: Mapped[str | None] = mapped_column(String(16))
    ended_on: Mapped[str | None] = mapped_column(String(16))
    description: Mapped[str | None] = mapped_column(Text())
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class JaProfileEducationRow(JaBase, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_profile_educations"

    id: Mapped[str] = id_column(primary_key=True)
    profile_id: Mapped[str] = mapped_column(
        String(ID_LENGTH), ForeignKey("ja_profiles.id", ondelete="CASCADE"), nullable=False
    )
    school: Mapped[str] = mapped_column(String(160), nullable=False)
    degree: Mapped[str | None] = mapped_column(String(120))
    field: Mapped[str | None] = mapped_column(String(120))
    started_on: Mapped[str | None] = mapped_column(String(16))
    ended_on: Mapped[str | None] = mapped_column(String(16))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class JaProfileSkillRow(JaBase, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_profile_skills"

    id: Mapped[str] = id_column(primary_key=True)
    profile_id: Mapped[str] = mapped_column(
        String(ID_LENGTH), ForeignKey("ja_profiles.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    level: Mapped[str | None] = mapped_column(String(32))
    years: Mapped[int | None] = mapped_column(Integer)
    category: Mapped[str | None] = mapped_column(String(80))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class JaResumeRow(JaEntity):
    __tablename__ = "ja_resumes"

    label: Mapped[str] = mapped_column(String(120), nullable=False)
    file_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    parsed: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    tailored_for_job_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    ats_score: Mapped[int | None] = mapped_column(Integer)
    active_version_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    parse_status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    source_filename: Mapped[str | None] = mapped_column(String(240))
    mime_type: Mapped[str | None] = mapped_column(String(120))


class JaResumeVersionRow(JaBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_resume_versions"
    __table_args__ = (
        UniqueConstraint("resume_id", "version_number", name="uq_ja_resume_versions_num"),
    )

    resume_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("ja_resumes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    parent_version_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    storage_key: Mapped[str | None] = mapped_column(String(300))
    original_filename: Mapped[str | None] = mapped_column(String(240))
    mime_type: Mapped[str | None] = mapped_column(String(120))
    file_size_bytes: Mapped[int | None] = mapped_column(Integer)
    sha256_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    raw_text: Mapped[str | None] = mapped_column(Text())
    structured_profile: Mapped[dict[str, Any]] = mapped_column(
        JsonType, nullable=False, default=dict
    )
    readability_report: Mapped[dict[str, Any]] = mapped_column(
        JsonType, nullable=False, default=dict
    )
    source_kind: Mapped[str] = mapped_column(String(24), nullable=False, default="uploaded")
    tailored_for_job_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class JaJobMatchAnalysisRow(JaBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_job_match_analyses"
    __table_args__ = (
        Index(
            "ix_ja_match_cache_key",
            "user_id",
            "resume_version_id",
            "job_content_hash",
            "config_version",
            "model_version",
        ),
    )

    job_ref_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    job_source_kind: Mapped[str] = mapped_column(String(24), nullable=False, default="ja_job")
    resume_id: Mapped[str] = mapped_column(String(ID_LENGTH), nullable=False, index=True)
    resume_version_id: Mapped[str] = mapped_column(String(ID_LENGTH), nullable=False, index=True)
    job_content_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    config_version: Mapped[str] = mapped_column(String(32), nullable=False, default="v1")
    model_version: Mapped[str] = mapped_column(String(80), nullable=False, default="deterministic")
    job_match_score: Mapped[int] = mapped_column(Integer, nullable=False)
    match_band: Mapped[str] = mapped_column(String(32), nullable=False)
    dimension_scores: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    weights_used: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    unknown_dimensions: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    matching_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    partial_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    missing_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    matching_experience: Mapped[str | None] = mapped_column(Text())
    experience_gap: Mapped[str | None] = mapped_column(Text())
    education_compatibility: Mapped[str | None] = mapped_column(String(40))
    location_compatibility: Mapped[str | None] = mapped_column(String(40))
    strengths: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    weaknesses: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    recommendations: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    evidence_map: Mapped[list[dict[str, Any]]] = mapped_column(
        JsonType, nullable=False, default=list
    )
    explanation_source: Mapped[str] = mapped_column(
        String(32), nullable=False, default="deterministic"
    )
    analyzed_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)


class JaAtsAnalysisRow(JaBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_ats_analyses"
    __table_args__ = (
        Index(
            "ix_ja_ats_cache_key",
            "user_id",
            "resume_version_id",
            "job_content_hash",
            "config_version",
            "model_version",
        ),
    )

    job_ref_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    resume_id: Mapped[str] = mapped_column(String(ID_LENGTH), nullable=False, index=True)
    resume_version_id: Mapped[str] = mapped_column(String(ID_LENGTH), nullable=False, index=True)
    job_content_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    config_version: Mapped[str] = mapped_column(String(32), nullable=False, default="v1")
    model_version: Mapped[str] = mapped_column(String(80), nullable=False, default="deterministic")
    job_match_score: Mapped[int] = mapped_column(Integer, nullable=False)
    required_keyword_coverage: Mapped[int] = mapped_column(Integer, nullable=False)
    preferred_keyword_coverage: Mapped[int] = mapped_column(Integer, nullable=False)
    experience_match: Mapped[int | None] = mapped_column(Integer)
    education_match: Mapped[int | None] = mapped_column(Integer)
    resume_readability: Mapped[int] = mapped_column(Integer, nullable=False)
    estimated_ats_compatibility: Mapped[int] = mapped_column(Integer, nullable=False)
    missing_keywords: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    matched_keywords: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    formatting_risks: Mapped[list[dict[str, Any]]] = mapped_column(
        JsonType, nullable=False, default=list
    )
    section_completeness: Mapped[dict[str, Any]] = mapped_column(
        JsonType, nullable=False, default=dict
    )
    strengths: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    weaknesses: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    recommendations: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    formula_breakdown: Mapped[dict[str, Any]] = mapped_column(
        JsonType, nullable=False, default=dict
    )
    analyzed_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)


class JaResumeImprovementRow(JaBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_resume_improvements"

    resume_id: Mapped[str] = mapped_column(String(ID_LENGTH), nullable=False, index=True)
    resume_version_id: Mapped[str] = mapped_column(String(ID_LENGTH), nullable=False, index=True)
    job_ref_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    job_title: Mapped[str | None] = mapped_column(String(240))
    company_name: Mapped[str | None] = mapped_column(String(160))
    suggestions: Mapped[list[dict[str, Any]]] = mapped_column(
        JsonType, nullable=False, default=list
    )
    summary: Mapped[str | None] = mapped_column(Text())
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="draft")
    applied_version_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    model_version: Mapped[str] = mapped_column(String(80), nullable=False, default="deterministic")


class JaAnswerBankRow(JaEntity):
    __tablename__ = "ja_answer_bank"

    question: Mapped[str] = mapped_column(String(500), nullable=False)
    variants: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    answer: Mapped[str] = mapped_column(Text(), nullable=False)
    tags: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    last_used_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    success_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class JaCompanyRow(JaEntity):
    __tablename__ = "ja_companies"

    name: Mapped[str] = mapped_column(String(160), nullable=False)
    normalized_name: Mapped[str | None] = mapped_column(String(160), index=True)
    domain: Mapped[str | None] = mapped_column(String(255))
    careers_url: Mapped[str | None] = mapped_column(String(500))
    ats_type: Mapped[str | None] = mapped_column(String(40))
    industry: Mapped[str | None] = mapped_column(String(80))
    location: Mapped[str | None] = mapped_column(String(160))
    notes: Mapped[str | None] = mapped_column(Text())
    logo_url: Mapped[str | None] = mapped_column(String(500))
    watchlisted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class JaJobRow(JaEntity):
    __tablename__ = "ja_jobs"
    __table_args__ = (
        Index("ix_ja_jobs_user_created_at", "user_id", "created_at"),
        Index("ix_ja_jobs_user_company", "user_id", "company_id"),
        UniqueConstraint("user_id", "source", "external_id", name="uq_ja_jobs_user_source_ext"),
    )

    source: Mapped[str | None] = mapped_column(String(40))
    external_id: Mapped[str | None] = mapped_column(String(120))
    url: Mapped[str | None] = mapped_column(String(1000))
    canonical_url: Mapped[str | None] = mapped_column(String(1000), index=True)
    dedupe_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    company_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    company_name: Mapped[str | None] = mapped_column(String(160))
    location: Mapped[str | None] = mapped_column(String(160))
    remote_type: Mapped[str | None] = mapped_column(String(32))
    work_mode: Mapped[str | None] = mapped_column(String(32))
    employment_type: Mapped[str | None] = mapped_column(String(48))
    seniority: Mapped[str | None] = mapped_column(String(40))
    experience_required: Mapped[str | None] = mapped_column(String(120))
    salary_range_text: Mapped[str | None] = mapped_column(String(120))
    salary_min: Mapped[int | None] = mapped_column(Integer)
    salary_max: Mapped[int | None] = mapped_column(Integer)
    salary_currency: Mapped[str | None] = mapped_column(String(8))
    salary_period: Mapped[str | None] = mapped_column(String(16))
    posted_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    description_raw: Mapped[str | None] = mapped_column(Text())
    description_clean: Mapped[str | None] = mapped_column(Text())
    job_summary: Mapped[str | None] = mapped_column(Text())
    required_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    preferred_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    technical_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    soft_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    responsibilities: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    qualifications: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    education_requirements: Mapped[list[str]] = mapped_column(
        JsonType, nullable=False, default=list
    )
    job_category: Mapped[str | None] = mapped_column(String(80))
    job_keywords: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    interview_prep_topics: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    requisition_id: Mapped[str | None] = mapped_column(String(120))
    portal_name: Mapped[str | None] = mapped_column(String(80))
    portal_type: Mapped[str | None] = mapped_column(String(40))
    source_type: Mapped[str | None] = mapped_column(String(40))
    detection_confidence: Mapped[float | None] = mapped_column(Float())
    scraped_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    ai_analyzed_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    ai_status: Mapped[str] = mapped_column(String(24), nullable=False, default="none")
    extracted: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    is_stale: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class JaApplicationRow(JaEntity):
    __tablename__ = "ja_applications"
    __table_args__ = (Index("ix_ja_applications_user_status", "user_id", "status"),)

    job_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    company_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    company_name: Mapped[str | None] = mapped_column(String(160))
    company_domain: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="saved")
    stage_order: Mapped[int | None] = mapped_column(Integer)
    priority: Mapped[int | None] = mapped_column(Integer)
    excitement: Mapped[int | None] = mapped_column(Integer)
    source: Mapped[str | None] = mapped_column(String(40))
    portal_name: Mapped[str | None] = mapped_column(String(80))
    job_url: Mapped[str | None] = mapped_column(String(1000))
    application_url: Mapped[str | None] = mapped_column(String(1000))
    external_application_id: Mapped[str | None] = mapped_column(String(120), index=True)
    requisition_id: Mapped[str | None] = mapped_column(String(120), index=True)
    candidate_id: Mapped[str | None] = mapped_column(String(120))
    confirmation_reference: Mapped[str | None] = mapped_column(String(120))
    resume_uploaded: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    resume_filename: Mapped[str | None] = mapped_column(String(160))
    application_started_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    applied_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    confirmation_received_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    applied_via: Mapped[str | None] = mapped_column(String(40))
    resume_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    cover_letter_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    salary_asked: Mapped[str | None] = mapped_column(String(80))
    referral_contact: Mapped[str | None] = mapped_column(String(160))
    next_action: Mapped[str | None] = mapped_column(String(240))
    next_action_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    follow_up_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    title: Mapped[str | None] = mapped_column(String(240))
    detection_confidence: Mapped[float | None] = mapped_column(Float())
    portal_confidence: Mapped[float | None] = mapped_column(Float())
    job_identity_confidence: Mapped[float | None] = mapped_column(Float())
    intent_confidence: Mapped[float | None] = mapped_column(Float())
    submission_confidence: Mapped[float | None] = mapped_column(Float())
    email_confirmation_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="none"
    )
    last_email_checked_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    latest_email_summary: Mapped[str | None] = mapped_column(String(300))
    latest_email_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    manual_status_override: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    notes: Mapped[str | None] = mapped_column(Text())
    submission_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="NOT_SUBMITTED"
    )
    detail_status: Mapped[str | None] = mapped_column(String(48))
    detection_session_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    detection_evidence: Mapped[dict[str, Any]] = mapped_column(
        JsonType, nullable=False, default=dict
    )
    gmail_permalink: Mapped[str | None] = mapped_column(String(500))
    matched_email_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    dedupe_fingerprint: Mapped[str | None] = mapped_column(String(128), index=True)
    interview_stage: Mapped[str | None] = mapped_column(String(64))
    outcome: Mapped[str | None] = mapped_column(String(40))


class JaApplicationEventRow(JaBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_application_events"
    __table_args__ = (Index("ix_ja_application_events_app", "application_id", "created_at"),)

    application_id: Mapped[str] = mapped_column(
        String(ID_LENGTH), ForeignKey("ja_applications.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    actor: Mapped[str] = mapped_column(String(32), nullable=False, default="user")
    confidence: Mapped[float | None] = mapped_column(Float())
    undo_of: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)


class JaContactRow(JaEntity):
    __tablename__ = "ja_contacts"

    name: Mapped[str] = mapped_column(String(160), nullable=False)
    role: Mapped[str | None] = mapped_column(String(120))
    company: Mapped[str | None] = mapped_column(String(160))
    email: Mapped[str | None] = mapped_column(String(320))
    linkedin_url: Mapped[str | None] = mapped_column(String(500))
    relationship: Mapped[str | None] = mapped_column(String(80))
    last_contacted_at: Mapped[datetime | None] = mapped_column(UTCDateTime())


class JaApplicationContactRow(JaBase):
    __tablename__ = "ja_application_contacts"

    application_id: Mapped[str] = mapped_column(
        String(ID_LENGTH), ForeignKey("ja_applications.id", ondelete="CASCADE"), primary_key=True
    )
    contact_id: Mapped[str] = mapped_column(
        String(ID_LENGTH), ForeignKey("ja_contacts.id", ondelete="CASCADE"), primary_key=True
    )


class JaInterviewRow(JaEntity):
    __tablename__ = "ja_interviews"

    application_id: Mapped[str] = mapped_column(
        String(ID_LENGTH), ForeignKey("ja_applications.id", ondelete="CASCADE"), nullable=False
    )
    round: Mapped[int | None] = mapped_column(Integer)
    kind: Mapped[str | None] = mapped_column(String(32))
    scheduled_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    duration_minutes: Mapped[int | None] = mapped_column(Integer)
    location: Mapped[str | None] = mapped_column(String(240))
    interviewers: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    prep_notes: Mapped[str | None] = mapped_column(Text())
    outcome: Mapped[str | None] = mapped_column(String(80))
    feedback: Mapped[str | None] = mapped_column(Text())


class JaReminderRow(JaEntity):
    __tablename__ = "ja_tasks_reminders"
    __table_args__ = (Index("ix_ja_tasks_reminders_due", "user_id", "due_at", "done"),)

    application_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    due_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    kind: Mapped[str] = mapped_column(String(32), nullable=False, default="custom")
    done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    channel: Mapped[str] = mapped_column(String(16), nullable=False, default="in_app")


class JaCaptureCandidateRow(JaEntity):
    __tablename__ = "ja_capture_candidates"

    source: Mapped[str] = mapped_column(String(40), nullable=False)
    source_ref: Mapped[str | None] = mapped_column(String(240))
    review_state: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    proposed: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    confidence: Mapped[float | None] = mapped_column(Float())
    application_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))


class JaFormSnapshotRow(JaEntity):
    __tablename__ = "ja_application_form_snapshots"

    application_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    ats_type: Mapped[str | None] = mapped_column(String(40))
    url: Mapped[str | None] = mapped_column(String(1000))
    fields: Mapped[list[dict[str, Any]]] = mapped_column(JsonType, nullable=False, default=list)
    new_questions: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    duration_seconds: Mapped[int | None] = mapped_column(Integer)


class JaDocumentRow(JaEntity):
    __tablename__ = "ja_documents"

    kind: Mapped[str] = mapped_column(String(32), nullable=False, default="cover_letter")
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    body: Mapped[str] = mapped_column(Text(), nullable=False)
    job_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    application_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    meta: Mapped[dict[str, Any]] = mapped_column("metadata", JsonType, nullable=False, default=dict)


class JaStatsDailyRow(JaBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_stats_daily"
    __table_args__ = (UniqueConstraint("user_id", "day", name="uq_ja_stats_daily_user_day"),)

    day: Mapped[str] = mapped_column(String(10), nullable=False)
    metrics: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)


class JaDetectionSettingsRow(JaBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_detection_settings"
    __table_args__ = (UniqueConstraint("user_id", name="uq_ja_detection_settings_user"),)

    config: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)


class JaBrowserEventRow(JaBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_browser_events"
    __table_args__ = (
        UniqueConstraint("user_id", "idempotency_key", name="uq_ja_browser_events_idem"),
        Index("ix_ja_browser_events_session", "user_id", "session_id", "created_at"),
    )

    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False)
    session_id: Mapped[str] = mapped_column(String(80), nullable=False)
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    state: Mapped[str] = mapped_column(String(32), nullable=False)
    classification: Mapped[str] = mapped_column(String(32), nullable=False)
    url: Mapped[str | None] = mapped_column(String(1000))
    application_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    candidate_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    confidence_overall: Mapped[float | None] = mapped_column(Float())
    submission_confidence: Mapped[float | None] = mapped_column(Float())
    stage: Mapped[str | None] = mapped_column(String(48))
    evidence: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    payload: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)


class JaStageProgressRow(JaEntity):
    """Highest stage and last sequence seen per browser session. Never holds an application status."""

    __tablename__ = "ja_stage_progress"
    __table_args__ = (UniqueConstraint("user_id", "client_session_id", name="uq_ja_stage_progress_session"),)

    client_session_id: Mapped[str] = mapped_column(String(80), nullable=False)
    highest_stage: Mapped[int] = mapped_column(Integer(), nullable=False, default=0)
    last_seq: Mapped[int] = mapped_column(Integer(), nullable=False, default=-1)


class JaDetectionSessionRow(JaEntity):
    __tablename__ = "ja_detection_sessions"
    __table_args__ = (
        Index("ix_ja_detection_sessions_user_updated", "user_id", "updated_at"),
        Index("ix_ja_detection_sessions_user_app", "user_id", "application_id"),
    )

    client_session_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    chain_stage: Mapped[str] = mapped_column(String(48), nullable=False, default="JOB_DETAILS")
    progress_state: Mapped[str] = mapped_column(String(32), nullable=False, default="IDLE")
    job_title: Mapped[str | None] = mapped_column(String(240))
    company_name: Mapped[str | None] = mapped_column(String(160))
    canonical_url: Mapped[str | None] = mapped_column(String(1000))
    original_listing_url: Mapped[str | None] = mapped_column(String(1000))
    application_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    redirect_urls: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    evidence: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    snapshot: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)


class JaEmailVerificationTaskRow(JaEntity):
    __tablename__ = "ja_email_verification_tasks"
    __table_args__ = (
        Index("ix_ja_email_verification_due", "status", "next_run_at"),
        Index("ix_ja_email_verification_user_app", "user_id", "application_id"),
    )

    application_id: Mapped[str] = mapped_column(String(ID_LENGTH), nullable=False, index=True)
    detection_session_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    attempt: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    next_run_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), index=True)
    last_run_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    last_error: Mapped[str | None] = mapped_column(String(400))
    search_query: Mapped[str | None] = mapped_column(String(500))
    matched_message_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    gmail_permalink: Mapped[str | None] = mapped_column(String(500))
    result: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
