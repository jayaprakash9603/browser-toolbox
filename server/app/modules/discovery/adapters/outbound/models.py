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
)


class DiscBase(Base):
    __abstract__ = True
    __owner__: ClassVar[str] = "discovery"


class DiscEntity(EntityMixin, UserOwnedMixin, DiscBase):
    __abstract__ = True


class DiscSavedSearchRow(DiscEntity):
    __tablename__ = "disc_saved_searches"

    name: Mapped[str] = mapped_column(String(120), nullable=False)
    source: Mapped[str] = mapped_column(String(40), nullable=False)
    query: Mapped[str] = mapped_column(String(240), nullable=False)
    filters: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class DiscListingRow(DiscEntity):
    __tablename__ = "disc_listings"
    __table_args__ = (
        UniqueConstraint("user_id", "dedupe_hash", name="uq_disc_listings_user_hash"),
    )

    source: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    external_id: Mapped[str] = mapped_column(String(120), nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    company: Mapped[str | None] = mapped_column(String(160))
    location: Mapped[str | None] = mapped_column(String(160))
    url: Mapped[str | None] = mapped_column(Text())
    dedupe_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    posted_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    raw: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)


class DiscWatchlistRow(DiscBase, IdMixin, UserOwnedMixin):
    __tablename__ = "disc_watchlist"
    __table_args__ = (
        UniqueConstraint("user_id", "listing_id", name="uq_disc_watchlist_user_listing"),
    )

    listing_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("disc_listings.id", ondelete="CASCADE"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)


class DiscSearchProfileRow(DiscEntity):
    __tablename__ = "disc_search_profiles"

    name: Mapped[str] = mapped_column(String(140), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    resume_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    professional_profile: Mapped[dict[str, Any]] = mapped_column(
        JsonType, nullable=False, default=dict
    )
    job_preferences: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    search_preferences: Mapped[dict[str, Any]] = mapped_column(
        JsonType, nullable=False, default=dict
    )
    matching_weights: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    search_frequency: Mapped[str] = mapped_column(String(24), nullable=False, default="manual")
    recurring_paused: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_run_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    next_run_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), index=True)


class DiscKeywordStrategyRow(DiscBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "disc_keyword_strategies"

    profile_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("disc_search_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    primary_titles: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    alternative_titles: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    required_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    preferred_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    keyword_combinations: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    boolean_queries: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    excluded_keywords: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    location_queries: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    reasoning: Mapped[str | None] = mapped_column(Text())
    source_mode: Mapped[str] = mapped_column(String(32), nullable=False, default="deterministic")
    model_version: Mapped[str | None] = mapped_column(String(80))
    approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class DiscCompanyWatchlistRow(DiscEntity):
    __tablename__ = "disc_company_watchlist"
    __table_args__ = (
        UniqueConstraint("user_id", "normalized_name", name="uq_disc_company_watch_user_name"),
    )

    company_name: Mapped[str] = mapped_column(String(160), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    company_domain: Mapped[str | None] = mapped_column(String(255))
    website_url: Mapped[str | None] = mapped_column(String(500))
    careers_url: Mapped[str | None] = mapped_column(String(500))
    ats_type: Mapped[str | None] = mapped_column(String(40))
    board_token: Mapped[str | None] = mapped_column(String(160))
    last_discovered_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    last_status: Mapped[str] = mapped_column(String(32), nullable=False, default="active")


class DiscDiscoveredJobRow(DiscEntity):
    __tablename__ = "disc_discovered_jobs"
    __table_args__ = (
        UniqueConstraint("user_id", "dedupe_key", name="uq_disc_discovered_jobs_user_dedupe"),
        Index("ix_disc_discovered_jobs_user_src_id", "user_id", "source", "source_job_id"),
    )

    source: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    source_job_id: Mapped[str] = mapped_column(String(160), nullable=False)
    source_capability: Mapped[str] = mapped_column(
        String(32), nullable=False, default="official_api"
    )
    job_title: Mapped[str] = mapped_column(String(240), nullable=False)
    normalized_title: Mapped[str] = mapped_column(String(240), nullable=False, index=True)
    company_name: Mapped[str | None] = mapped_column(String(160))
    normalized_company: Mapped[str | None] = mapped_column(String(160), index=True)
    company_domain: Mapped[str | None] = mapped_column(String(255), index=True)
    company_logo_url: Mapped[str | None] = mapped_column(String(500))
    location: Mapped[str | None] = mapped_column(String(200))
    work_mode: Mapped[str | None] = mapped_column(String(32))
    employment_type: Mapped[str | None] = mapped_column(String(48))
    experience_required: Mapped[str | None] = mapped_column(String(120))
    experience_min_years: Mapped[float | None] = mapped_column(Float())
    experience_max_years: Mapped[float | None] = mapped_column(Float())
    salary_range: Mapped[str | None] = mapped_column(String(160))
    salary_min: Mapped[int | None] = mapped_column(Integer)
    salary_max: Mapped[int | None] = mapped_column(Integer)
    salary_currency: Mapped[str | None] = mapped_column(String(12))
    job_category: Mapped[str | None] = mapped_column(String(80))
    job_description: Mapped[str | None] = mapped_column(Text())
    ai_summary: Mapped[str | None] = mapped_column(Text())
    required_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    preferred_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    job_url: Mapped[str | None] = mapped_column(String(1000))
    canonical_url: Mapped[str | None] = mapped_column(String(1000), index=True)
    requisition_id: Mapped[str | None] = mapped_column(String(120), index=True)
    posted_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), index=True)
    first_seen_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    last_verified_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    availability_status: Mapped[str] = mapped_column(String(24), nullable=False, default="active")
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    dedupe_key: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    data_origin: Mapped[str] = mapped_column(String(24), nullable=False, default="live")
    provenance: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)


class DiscSearchTaskRow(DiscBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "disc_search_tasks"
    __table_args__ = (Index("ix_disc_search_tasks_user_created", "user_id", "created_at"),)

    search_profile_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    resume_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    resume_version_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    trigger_kind: Mapped[str] = mapped_column(String(24), nullable=False, default="manual")
    priority: Mapped[str] = mapped_column(String(16), nullable=False, default="high")
    search_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="QUEUED", index=True
    )
    current_stage: Mapped[str] = mapped_column(String(40), nullable=False, default="QUEUED")
    progress_percentage: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_sources: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed_sources: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    failed_sources: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_jobs_discovered: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    jobs_deduplicated: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    jobs_processed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    jobs_failed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    jobs_filtered: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    jobs_matched: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    jobs_already_applied: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cancel_requested: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    started_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    completed_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    keywords_snapshot: Mapped[dict[str, Any]] = mapped_column(
        JsonType, nullable=False, default=dict
    )
    sources_snapshot: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    profile_snapshot: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    error_summary: Mapped[str | None] = mapped_column(Text())


class DiscSearchSourceRunRow(DiscBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "disc_search_source_runs"
    __table_args__ = (
        UniqueConstraint("search_id", "source_id", name="uq_disc_source_runs_search_source"),
    )

    search_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("disc_search_tasks.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    source_id: Mapped[str] = mapped_column(String(40), nullable=False)
    capability: Mapped[str] = mapped_column(String(32), nullable=False, default="official_api")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    jobs_found: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    from_cache: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    duration_ms: Mapped[int | None] = mapped_column(Integer)
    error_message: Mapped[str | None] = mapped_column(Text())
    started_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    completed_at: Mapped[datetime | None] = mapped_column(UTCDateTime())


class DiscSearchResultRow(DiscBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "disc_search_results"
    __table_args__ = (
        UniqueConstraint("search_id", "discovered_job_id", name="uq_disc_search_results_pair"),
        Index("ix_disc_search_results_user_score", "user_id", "search_id", "job_match_score"),
    )

    search_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("disc_search_tasks.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    discovered_job_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("disc_discovered_jobs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    filter_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="MEETS_CRITERIA", index=True
    )
    filter_reasons: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    match_status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    job_match_score: Mapped[int | None] = mapped_column(Integer, index=True)
    match_band: Mapped[str | None] = mapped_column(String(32))
    ats_compatibility_score: Mapped[int | None] = mapped_column(Integer, index=True)
    required_keyword_coverage: Mapped[int | None] = mapped_column(Integer)
    preferred_keyword_coverage: Mapped[int | None] = mapped_column(Integer)
    matching_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    missing_skills: Mapped[list[str]] = mapped_column(JsonType, nullable=False, default=list)
    match_summary: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    ats_summary: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    application_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="NOT_APPLIED", index=True
    )
    matched_application_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    matched_application_stage: Mapped[str | None] = mapped_column(String(32))
    matched_applied_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    application_match_reason: Mapped[str | None] = mapped_column(String(120))
    is_saved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    is_dismissed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    analysis_origin: Mapped[str] = mapped_column(String(24), nullable=False, default="estimated")


class DiscDiscoveryEventRow(DiscBase, IdMixin, TimestampMixin, UserOwnedMixin):
    __tablename__ = "disc_discovery_events"

    search_id: Mapped[str | None] = mapped_column(String(ID_LENGTH), index=True)
    event_type: Mapped[str] = mapped_column(String(48), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
