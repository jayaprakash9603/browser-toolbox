"""discovery engine profiles, keyword strategies, tasks, jobs, results and events

Revision ID: 8b0d2f4a6c8e
Revises: a1b2c3d4e5f6
Create Date: 2026-11-26 20:05:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

from app.core.db import base as app_types

revision: str = "8b0d2f4a6c8e"
down_revision: str | Sequence[str] | None = "a1b2c3d4e5f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _json_col() -> sa.JSON:
    return sa.JSON().with_variant(mysql.JSON(), "mysql")


def upgrade() -> None:
    op.create_table(
        "disc_search_profiles",
        sa.Column("name", sa.String(length=140), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("resume_id", sa.String(length=36), nullable=True),
        sa.Column("professional_profile", _json_col(), nullable=False),
        sa.Column("job_preferences", _json_col(), nullable=False),
        sa.Column("search_preferences", _json_col(), nullable=False),
        sa.Column("matching_weights", _json_col(), nullable=False),
        sa.Column("search_frequency", sa.String(length=24), nullable=False),
        sa.Column("recurring_paused", sa.Boolean(), nullable=False),
        sa.Column("last_run_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("next_run_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_search_profiles_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_search_profiles")),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_disc_search_profiles_resume_id"),
        "disc_search_profiles",
        ["resume_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_disc_search_profiles_next_run_at"),
        "disc_search_profiles",
        ["next_run_at"],
        unique=False,
    )
    op.create_index(
        op.f("ix_disc_search_profiles_user_id"),
        "disc_search_profiles",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "disc_keyword_strategies",
        sa.Column("profile_id", sa.String(length=36), nullable=False),
        sa.Column("primary_titles", _json_col(), nullable=False),
        sa.Column("alternative_titles", _json_col(), nullable=False),
        sa.Column("required_skills", _json_col(), nullable=False),
        sa.Column("preferred_skills", _json_col(), nullable=False),
        sa.Column("keyword_combinations", _json_col(), nullable=False),
        sa.Column("boolean_queries", _json_col(), nullable=False),
        sa.Column("excluded_keywords", _json_col(), nullable=False),
        sa.Column("location_queries", _json_col(), nullable=False),
        sa.Column("reasoning", sa.Text(), nullable=True),
        sa.Column("source_mode", sa.String(length=32), nullable=False),
        sa.Column("model_version", sa.String(length=80), nullable=True),
        sa.Column("approved", sa.Boolean(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["profile_id"],
            ["disc_search_profiles.id"],
            name=op.f("fk_disc_keyword_strategies_profile_id"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_keyword_strategies_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_keyword_strategies")),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_disc_keyword_strategies_profile_id"),
        "disc_keyword_strategies",
        ["profile_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_disc_keyword_strategies_user_id"),
        "disc_keyword_strategies",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "disc_company_watchlist",
        sa.Column("company_name", sa.String(length=160), nullable=False),
        sa.Column("normalized_name", sa.String(length=160), nullable=False),
        sa.Column("company_domain", sa.String(length=255), nullable=True),
        sa.Column("website_url", sa.String(length=500), nullable=True),
        sa.Column("careers_url", sa.String(length=500), nullable=True),
        sa.Column("ats_type", sa.String(length=40), nullable=True),
        sa.Column("board_token", sa.String(length=160), nullable=True),
        sa.Column("last_discovered_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("last_status", sa.String(length=32), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_company_watchlist_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_company_watchlist")),
        sa.UniqueConstraint("user_id", "normalized_name", name="uq_disc_company_watch_user_name"),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_disc_company_watchlist_normalized_name"),
        "disc_company_watchlist",
        ["normalized_name"],
        unique=False,
    )
    op.create_index(
        op.f("ix_disc_company_watchlist_user_id"),
        "disc_company_watchlist",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "disc_discovered_jobs",
        sa.Column("source", sa.String(length=40), nullable=False),
        sa.Column("source_job_id", sa.String(length=160), nullable=False),
        sa.Column("source_capability", sa.String(length=32), nullable=False),
        sa.Column("job_title", sa.String(length=240), nullable=False),
        sa.Column("normalized_title", sa.String(length=240), nullable=False),
        sa.Column("company_name", sa.String(length=160), nullable=True),
        sa.Column("normalized_company", sa.String(length=160), nullable=True),
        sa.Column("company_domain", sa.String(length=255), nullable=True),
        sa.Column("company_logo_url", sa.String(length=500), nullable=True),
        sa.Column("location", sa.String(length=200), nullable=True),
        sa.Column("work_mode", sa.String(length=32), nullable=True),
        sa.Column("employment_type", sa.String(length=48), nullable=True),
        sa.Column("experience_required", sa.String(length=120), nullable=True),
        sa.Column("experience_min_years", sa.Float(), nullable=True),
        sa.Column("experience_max_years", sa.Float(), nullable=True),
        sa.Column("salary_range", sa.String(length=160), nullable=True),
        sa.Column("salary_min", sa.Integer(), nullable=True),
        sa.Column("salary_max", sa.Integer(), nullable=True),
        sa.Column("salary_currency", sa.String(length=12), nullable=True),
        sa.Column("job_category", sa.String(length=80), nullable=True),
        sa.Column("job_description", sa.Text(), nullable=True),
        sa.Column("ai_summary", sa.Text(), nullable=True),
        sa.Column("required_skills", _json_col(), nullable=False),
        sa.Column("preferred_skills", _json_col(), nullable=False),
        sa.Column("job_url", sa.String(length=1000), nullable=True),
        sa.Column("canonical_url", sa.String(length=1000), nullable=True),
        sa.Column("requisition_id", sa.String(length=120), nullable=True),
        sa.Column("posted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("first_seen_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("last_verified_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("availability_status", sa.String(length=24), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column("dedupe_key", sa.String(length=64), nullable=False),
        sa.Column("data_origin", sa.String(length=24), nullable=False),
        sa.Column("provenance", _json_col(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_discovered_jobs_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_discovered_jobs")),
        sa.UniqueConstraint("user_id", "dedupe_key", name="uq_disc_discovered_jobs_user_dedupe"),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    for col in (
        "source",
        "normalized_title",
        "normalized_company",
        "company_domain",
        "canonical_url",
        "requisition_id",
        "posted_at",
        "content_hash",
        "dedupe_key",
        "user_id",
    ):
        op.create_index(
            op.f(f"ix_disc_discovered_jobs_{col}"), "disc_discovered_jobs", [col], unique=False
        )
    op.create_index(
        "ix_disc_discovered_jobs_user_src_id",
        "disc_discovered_jobs",
        ["user_id", "source", "source_job_id"],
        unique=False,
    )

    op.create_table(
        "disc_search_tasks",
        sa.Column("search_profile_id", sa.String(length=36), nullable=True),
        sa.Column("resume_id", sa.String(length=36), nullable=True),
        sa.Column("resume_version_id", sa.String(length=36), nullable=True),
        sa.Column("trigger_kind", sa.String(length=24), nullable=False),
        sa.Column("priority", sa.String(length=16), nullable=False),
        sa.Column("search_status", sa.String(length=32), nullable=False),
        sa.Column("current_stage", sa.String(length=40), nullable=False),
        sa.Column("progress_percentage", sa.Integer(), nullable=False),
        sa.Column("total_sources", sa.Integer(), nullable=False),
        sa.Column("completed_sources", sa.Integer(), nullable=False),
        sa.Column("failed_sources", sa.Integer(), nullable=False),
        sa.Column("total_jobs_discovered", sa.Integer(), nullable=False),
        sa.Column("jobs_deduplicated", sa.Integer(), nullable=False),
        sa.Column("jobs_processed", sa.Integer(), nullable=False),
        sa.Column("jobs_failed", sa.Integer(), nullable=False),
        sa.Column("jobs_filtered", sa.Integer(), nullable=False),
        sa.Column("jobs_matched", sa.Integer(), nullable=False),
        sa.Column("jobs_already_applied", sa.Integer(), nullable=False),
        sa.Column("cancel_requested", sa.Boolean(), nullable=False),
        sa.Column("started_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("completed_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("keywords_snapshot", _json_col(), nullable=False),
        sa.Column("sources_snapshot", _json_col(), nullable=False),
        sa.Column("profile_snapshot", _json_col(), nullable=False),
        sa.Column("error_summary", sa.Text(), nullable=True),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_search_tasks_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_search_tasks")),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_disc_search_tasks_search_profile_id"),
        "disc_search_tasks",
        ["search_profile_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_disc_search_tasks_search_status"),
        "disc_search_tasks",
        ["search_status"],
        unique=False,
    )
    op.create_index(
        op.f("ix_disc_search_tasks_user_id"), "disc_search_tasks", ["user_id"], unique=False
    )
    op.create_index(
        "ix_disc_search_tasks_user_created",
        "disc_search_tasks",
        ["user_id", "created_at"],
        unique=False,
    )

    op.create_table(
        "disc_search_source_runs",
        sa.Column("search_id", sa.String(length=36), nullable=False),
        sa.Column("source_id", sa.String(length=40), nullable=False),
        sa.Column("capability", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("jobs_found", sa.Integer(), nullable=False),
        sa.Column("from_cache", sa.Boolean(), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("started_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("completed_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["search_id"],
            ["disc_search_tasks.id"],
            name=op.f("fk_disc_search_source_runs_search_id"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_search_source_runs_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_search_source_runs")),
        sa.UniqueConstraint("search_id", "source_id", name="uq_disc_source_runs_search_source"),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_disc_search_source_runs_search_id"),
        "disc_search_source_runs",
        ["search_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_disc_search_source_runs_user_id"),
        "disc_search_source_runs",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "disc_search_results",
        sa.Column("search_id", sa.String(length=36), nullable=False),
        sa.Column("discovered_job_id", sa.String(length=36), nullable=False),
        sa.Column("filter_status", sa.String(length=24), nullable=False),
        sa.Column("filter_reasons", _json_col(), nullable=False),
        sa.Column("match_status", sa.String(length=24), nullable=False),
        sa.Column("job_match_score", sa.Integer(), nullable=True),
        sa.Column("match_band", sa.String(length=32), nullable=True),
        sa.Column("ats_compatibility_score", sa.Integer(), nullable=True),
        sa.Column("required_keyword_coverage", sa.Integer(), nullable=True),
        sa.Column("preferred_keyword_coverage", sa.Integer(), nullable=True),
        sa.Column("matching_skills", _json_col(), nullable=False),
        sa.Column("missing_skills", _json_col(), nullable=False),
        sa.Column("match_summary", _json_col(), nullable=False),
        sa.Column("ats_summary", _json_col(), nullable=False),
        sa.Column("application_status", sa.String(length=32), nullable=False),
        sa.Column("matched_application_id", sa.String(length=36), nullable=True),
        sa.Column("matched_application_stage", sa.String(length=32), nullable=True),
        sa.Column("matched_applied_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("application_match_reason", sa.String(length=120), nullable=True),
        sa.Column("is_saved", sa.Boolean(), nullable=False),
        sa.Column("is_dismissed", sa.Boolean(), nullable=False),
        sa.Column("analysis_origin", sa.String(length=24), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["discovered_job_id"],
            ["disc_discovered_jobs.id"],
            name=op.f("fk_disc_search_results_discovered_job_id"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["search_id"],
            ["disc_search_tasks.id"],
            name=op.f("fk_disc_search_results_search_id"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_search_results_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_search_results")),
        sa.UniqueConstraint("search_id", "discovered_job_id", name="uq_disc_search_results_pair"),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    for col in (
        "search_id",
        "discovered_job_id",
        "filter_status",
        "job_match_score",
        "ats_compatibility_score",
        "application_status",
        "matched_application_id",
        "is_saved",
        "is_dismissed",
        "user_id",
    ):
        op.create_index(
            op.f(f"ix_disc_search_results_{col}"), "disc_search_results", [col], unique=False
        )
    op.create_index(
        "ix_disc_search_results_user_score",
        "disc_search_results",
        ["user_id", "search_id", "job_match_score"],
        unique=False,
    )

    op.create_table(
        "disc_discovery_events",
        sa.Column("search_id", sa.String(length=36), nullable=True),
        sa.Column("event_type", sa.String(length=48), nullable=False),
        sa.Column("payload", _json_col(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_discovery_events_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_discovery_events")),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_disc_discovery_events_search_id"),
        "disc_discovery_events",
        ["search_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_disc_discovery_events_user_id"),
        "disc_discovery_events",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_disc_discovery_events_user_id"), table_name="disc_discovery_events")
    op.drop_index(op.f("ix_disc_discovery_events_search_id"), table_name="disc_discovery_events")
    op.drop_table("disc_discovery_events")

    op.drop_index("ix_disc_search_results_user_score", table_name="disc_search_results")
    for col in (
        "user_id",
        "is_dismissed",
        "is_saved",
        "matched_application_id",
        "application_status",
        "ats_compatibility_score",
        "job_match_score",
        "filter_status",
        "discovered_job_id",
        "search_id",
    ):
        op.drop_index(op.f(f"ix_disc_search_results_{col}"), table_name="disc_search_results")
    op.drop_table("disc_search_results")

    op.drop_index(op.f("ix_disc_search_source_runs_user_id"), table_name="disc_search_source_runs")
    op.drop_index(
        op.f("ix_disc_search_source_runs_search_id"), table_name="disc_search_source_runs"
    )
    op.drop_table("disc_search_source_runs")

    op.drop_index("ix_disc_search_tasks_user_created", table_name="disc_search_tasks")
    op.drop_index(op.f("ix_disc_search_tasks_user_id"), table_name="disc_search_tasks")
    op.drop_index(op.f("ix_disc_search_tasks_search_status"), table_name="disc_search_tasks")
    op.drop_index(op.f("ix_disc_search_tasks_search_profile_id"), table_name="disc_search_tasks")
    op.drop_table("disc_search_tasks")

    op.drop_index("ix_disc_discovered_jobs_user_src_id", table_name="disc_discovered_jobs")
    for col in (
        "user_id",
        "dedupe_key",
        "content_hash",
        "posted_at",
        "requisition_id",
        "canonical_url",
        "company_domain",
        "normalized_company",
        "normalized_title",
        "source",
    ):
        op.drop_index(op.f(f"ix_disc_discovered_jobs_{col}"), table_name="disc_discovered_jobs")
    op.drop_table("disc_discovered_jobs")

    op.drop_index(op.f("ix_disc_company_watchlist_user_id"), table_name="disc_company_watchlist")
    op.drop_index(
        op.f("ix_disc_company_watchlist_normalized_name"), table_name="disc_company_watchlist"
    )
    op.drop_table("disc_company_watchlist")

    op.drop_index(op.f("ix_disc_keyword_strategies_user_id"), table_name="disc_keyword_strategies")
    op.drop_index(
        op.f("ix_disc_keyword_strategies_profile_id"), table_name="disc_keyword_strategies"
    )
    op.drop_table("disc_keyword_strategies")

    op.drop_index(op.f("ix_disc_search_profiles_user_id"), table_name="disc_search_profiles")
    op.drop_index(op.f("ix_disc_search_profiles_next_run_at"), table_name="disc_search_profiles")
    op.drop_index(op.f("ix_disc_search_profiles_resume_id"), table_name="disc_search_profiles")
    op.drop_table("disc_search_profiles")
