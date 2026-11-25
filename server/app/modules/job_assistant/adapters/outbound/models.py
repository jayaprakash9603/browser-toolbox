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
    dedupe_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    company_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    company_name: Mapped[str | None] = mapped_column(String(160))
    location: Mapped[str | None] = mapped_column(String(160))
    remote_type: Mapped[str | None] = mapped_column(String(32))
    employment_type: Mapped[str | None] = mapped_column(String(32))
    seniority: Mapped[str | None] = mapped_column(String(40))
    salary_min: Mapped[int | None] = mapped_column(Integer)
    salary_max: Mapped[int | None] = mapped_column(Integer)
    salary_currency: Mapped[str | None] = mapped_column(String(8))
    salary_period: Mapped[str | None] = mapped_column(String(16))
    posted_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    description_raw: Mapped[str | None] = mapped_column(Text())
    description_clean: Mapped[str | None] = mapped_column(Text())
    extracted: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    is_stale: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class JaApplicationRow(JaEntity):
    __tablename__ = "ja_applications"
    __table_args__ = (Index("ix_ja_applications_user_status", "user_id", "status"),)

    job_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    company_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="saved")
    stage_order: Mapped[int | None] = mapped_column(Integer)
    priority: Mapped[int | None] = mapped_column(Integer)
    excitement: Mapped[int | None] = mapped_column(Integer)
    source: Mapped[str | None] = mapped_column(String(40))
    applied_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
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


class JaApplicationEventRow(JaBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "ja_application_events"
    __table_args__ = (Index("ix_ja_application_events_app", "application_id", "created_at"),)

    application_id: Mapped[str] = mapped_column(
        String(ID_LENGTH), ForeignKey("ja_applications.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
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
