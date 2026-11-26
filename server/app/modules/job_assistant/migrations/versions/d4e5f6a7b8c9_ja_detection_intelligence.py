"""ja detection intelligence, enrichment fields, settings and browser events

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-11-26 19:20:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

from app.core.db import base as app_types

revision: str = "d4e5f6a7b8c9"
down_revision: str | Sequence[str] | None = "c3d4e5f6a7b8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _json_col() -> sa.JSON:
    return sa.JSON().with_variant(mysql.JSON(), "mysql")


def upgrade() -> None:
    with op.batch_alter_table("ja_jobs", schema=None) as batch_op:
        batch_op.add_column(sa.Column("canonical_url", sa.String(length=1000), nullable=True))
        batch_op.add_column(sa.Column("work_mode", sa.String(length=32), nullable=True))
        batch_op.add_column(sa.Column("experience_required", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("salary_range_text", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("job_summary", sa.Text(), nullable=True))
        batch_op.add_column(
            sa.Column("required_skills", _json_col(), nullable=False, server_default="[]")
        )
        batch_op.add_column(
            sa.Column("preferred_skills", _json_col(), nullable=False, server_default="[]")
        )
        batch_op.add_column(
            sa.Column("technical_skills", _json_col(), nullable=False, server_default="[]")
        )
        batch_op.add_column(
            sa.Column("soft_skills", _json_col(), nullable=False, server_default="[]")
        )
        batch_op.add_column(
            sa.Column("responsibilities", _json_col(), nullable=False, server_default="[]")
        )
        batch_op.add_column(
            sa.Column("qualifications", _json_col(), nullable=False, server_default="[]")
        )
        batch_op.add_column(
            sa.Column("education_requirements", _json_col(), nullable=False, server_default="[]")
        )
        batch_op.add_column(sa.Column("job_category", sa.String(length=80), nullable=True))
        batch_op.add_column(
            sa.Column("job_keywords", _json_col(), nullable=False, server_default="[]")
        )
        batch_op.add_column(
            sa.Column("interview_prep_topics", _json_col(), nullable=False, server_default="[]")
        )
        batch_op.add_column(sa.Column("requisition_id", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("portal_name", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("scraped_at", app_types.UTCDateTime(), nullable=True))
        batch_op.add_column(sa.Column("ai_analyzed_at", app_types.UTCDateTime(), nullable=True))
        batch_op.add_column(
            sa.Column("ai_status", sa.String(length=24), nullable=False, server_default="none")
        )
        batch_op.create_index(
            batch_op.f("ix_ja_jobs_canonical_url"), ["canonical_url"], unique=False
        )

    with op.batch_alter_table("ja_applications", schema=None) as batch_op:
        batch_op.add_column(sa.Column("company_name", sa.String(length=160), nullable=True))
        batch_op.add_column(sa.Column("company_domain", sa.String(length=255), nullable=True))
        batch_op.add_column(sa.Column("portal_name", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("job_url", sa.String(length=1000), nullable=True))
        batch_op.add_column(sa.Column("application_url", sa.String(length=1000), nullable=True))
        batch_op.add_column(
            sa.Column("external_application_id", sa.String(length=120), nullable=True)
        )
        batch_op.add_column(sa.Column("requisition_id", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("candidate_id", sa.String(length=120), nullable=True))
        batch_op.add_column(
            sa.Column("confirmation_reference", sa.String(length=120), nullable=True)
        )
        batch_op.add_column(
            sa.Column("resume_uploaded", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(sa.Column("resume_filename", sa.String(length=160), nullable=True))
        batch_op.add_column(
            sa.Column("application_started_at", app_types.UTCDateTime(), nullable=True)
        )
        batch_op.add_column(
            sa.Column("confirmation_received_at", app_types.UTCDateTime(), nullable=True)
        )
        batch_op.add_column(sa.Column("detection_confidence", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("portal_confidence", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("job_identity_confidence", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("intent_confidence", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("submission_confidence", sa.Float(), nullable=True))
        batch_op.add_column(
            sa.Column(
                "email_confirmation_status",
                sa.String(length=24),
                nullable=False,
                server_default="none",
            )
        )
        batch_op.add_column(
            sa.Column("last_email_checked_at", app_types.UTCDateTime(), nullable=True)
        )
        batch_op.add_column(sa.Column("latest_email_summary", sa.String(length=300), nullable=True))
        batch_op.add_column(sa.Column("latest_email_at", app_types.UTCDateTime(), nullable=True))
        batch_op.add_column(
            sa.Column(
                "manual_status_override", sa.Boolean(), nullable=False, server_default=sa.false()
            )
        )
        batch_op.add_column(sa.Column("notes", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("dedupe_fingerprint", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("interview_stage", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("outcome", sa.String(length=40), nullable=True))
        batch_op.create_index(
            batch_op.f("ix_ja_applications_external_application_id"),
            ["external_application_id"],
            unique=False,
        )
        batch_op.create_index(
            batch_op.f("ix_ja_applications_requisition_id"), ["requisition_id"], unique=False
        )
        batch_op.create_index(
            batch_op.f("ix_ja_applications_dedupe_fingerprint"),
            ["dedupe_fingerprint"],
            unique=False,
        )

    op.create_table(
        "ja_detection_settings",
        sa.Column("config", _json_col(), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_ja_detection_settings_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ja_detection_settings")),
        sa.UniqueConstraint("user_id", name="uq_ja_detection_settings_user"),
        info={"owner": "job_assistant"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_ja_detection_settings_user_id"), "ja_detection_settings", ["user_id"], unique=False
    )

    op.create_table(
        "ja_browser_events",
        sa.Column("idempotency_key", sa.String(length=160), nullable=False),
        sa.Column("session_id", sa.String(length=80), nullable=False),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("state", sa.String(length=32), nullable=False),
        sa.Column("classification", sa.String(length=32), nullable=False),
        sa.Column("url", sa.String(length=1000), nullable=True),
        sa.Column("application_id", sa.String(length=36), nullable=True),
        sa.Column("candidate_id", sa.String(length=36), nullable=True),
        sa.Column("confidence_overall", sa.Float(), nullable=True),
        sa.Column("submission_confidence", sa.Float(), nullable=True),
        sa.Column("payload", _json_col(), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_ja_browser_events_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ja_browser_events")),
        sa.UniqueConstraint("user_id", "idempotency_key", name="uq_ja_browser_events_idem"),
        info={"owner": "job_assistant"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_ja_browser_events_user_id"), "ja_browser_events", ["user_id"], unique=False
    )
    op.create_index(
        op.f("ix_ja_browser_events_application_id"),
        "ja_browser_events",
        ["application_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_browser_events_candidate_id"),
        "ja_browser_events",
        ["candidate_id"],
        unique=False,
    )
    op.create_index(
        "ix_ja_browser_events_session",
        "ja_browser_events",
        ["user_id", "session_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_ja_browser_events_session", table_name="ja_browser_events")
    op.drop_index(op.f("ix_ja_browser_events_candidate_id"), table_name="ja_browser_events")
    op.drop_index(op.f("ix_ja_browser_events_application_id"), table_name="ja_browser_events")
    op.drop_index(op.f("ix_ja_browser_events_user_id"), table_name="ja_browser_events")
    op.drop_table("ja_browser_events")
    op.drop_index(op.f("ix_ja_detection_settings_user_id"), table_name="ja_detection_settings")
    op.drop_table("ja_detection_settings")

    with op.batch_alter_table("ja_applications", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_ja_applications_dedupe_fingerprint"))
        batch_op.drop_index(batch_op.f("ix_ja_applications_requisition_id"))
        batch_op.drop_index(batch_op.f("ix_ja_applications_external_application_id"))
        for col in (
            "outcome",
            "interview_stage",
            "dedupe_fingerprint",
            "notes",
            "manual_status_override",
            "latest_email_at",
            "latest_email_summary",
            "last_email_checked_at",
            "email_confirmation_status",
            "submission_confidence",
            "intent_confidence",
            "job_identity_confidence",
            "portal_confidence",
            "detection_confidence",
            "confirmation_received_at",
            "application_started_at",
            "resume_filename",
            "resume_uploaded",
            "confirmation_reference",
            "candidate_id",
            "requisition_id",
            "external_application_id",
            "application_url",
            "job_url",
            "portal_name",
            "company_domain",
            "company_name",
        ):
            batch_op.drop_column(col)

    with op.batch_alter_table("ja_jobs", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_ja_jobs_canonical_url"))
        for col in (
            "ai_status",
            "ai_analyzed_at",
            "scraped_at",
            "portal_name",
            "requisition_id",
            "interview_prep_topics",
            "job_keywords",
            "job_category",
            "education_requirements",
            "qualifications",
            "responsibilities",
            "soft_skills",
            "technical_skills",
            "preferred_skills",
            "required_skills",
            "job_summary",
            "salary_range_text",
            "experience_required",
            "work_mode",
            "canonical_url",
        ):
            batch_op.drop_column(col)
