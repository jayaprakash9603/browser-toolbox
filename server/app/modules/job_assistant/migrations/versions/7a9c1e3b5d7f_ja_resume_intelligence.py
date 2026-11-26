"""ja resume intelligence, versioning, hybrid match, ats and improvements

Revision ID: 7a9c1e3b5d7f
Revises: d4e5f6a7b8c9
Create Date: 2026-11-26 20:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

from app.core.db import base as app_types

revision: str = "7a9c1e3b5d7f"
down_revision: str | Sequence[str] | None = "d4e5f6a7b8c9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _json_col() -> sa.JSON:
    return sa.JSON().with_variant(mysql.JSON(), "mysql")


def upgrade() -> None:
    with op.batch_alter_table("ja_resumes", schema=None) as batch_op:
        batch_op.add_column(sa.Column("active_version_id", sa.String(length=36), nullable=True))
        batch_op.add_column(
            sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(
            sa.Column(
                "parse_status", sa.String(length=32), nullable=False, server_default="pending"
            )
        )
        batch_op.add_column(sa.Column("source_filename", sa.String(length=240), nullable=True))
        batch_op.add_column(sa.Column("mime_type", sa.String(length=120), nullable=True))

    op.create_table(
        "ja_resume_versions",
        sa.Column("resume_id", sa.String(length=36), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("parent_version_id", sa.String(length=36), nullable=True),
        sa.Column("storage_key", sa.String(length=300), nullable=True),
        sa.Column("original_filename", sa.String(length=240), nullable=True),
        sa.Column("mime_type", sa.String(length=120), nullable=True),
        sa.Column("file_size_bytes", sa.Integer(), nullable=True),
        sa.Column("sha256_hash", sa.String(length=64), nullable=True),
        sa.Column("raw_text", sa.Text(), nullable=True),
        sa.Column("structured_profile", _json_col(), nullable=False),
        sa.Column("readability_report", _json_col(), nullable=False),
        sa.Column("source_kind", sa.String(length=24), nullable=False),
        sa.Column("tailored_for_job_id", sa.String(length=36), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["resume_id"],
            ["ja_resumes.id"],
            name=op.f("fk_ja_resume_versions_resume_id"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_ja_resume_versions_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ja_resume_versions")),
        sa.UniqueConstraint("resume_id", "version_number", name="uq_ja_resume_versions_num"),
        info={"owner": "job_assistant"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_ja_resume_versions_resume_id"), "ja_resume_versions", ["resume_id"], unique=False
    )
    op.create_index(
        op.f("ix_ja_resume_versions_sha256_hash"),
        "ja_resume_versions",
        ["sha256_hash"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_resume_versions_tailored_for_job_id"),
        "ja_resume_versions",
        ["tailored_for_job_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_resume_versions_user_id"), "ja_resume_versions", ["user_id"], unique=False
    )

    op.create_table(
        "ja_job_match_analyses",
        sa.Column("job_ref_id", sa.String(length=64), nullable=False),
        sa.Column("job_source_kind", sa.String(length=24), nullable=False),
        sa.Column("resume_id", sa.String(length=36), nullable=False),
        sa.Column("resume_version_id", sa.String(length=36), nullable=False),
        sa.Column("job_content_hash", sa.String(length=64), nullable=False),
        sa.Column("config_version", sa.String(length=32), nullable=False),
        sa.Column("model_version", sa.String(length=80), nullable=False),
        sa.Column("job_match_score", sa.Integer(), nullable=False),
        sa.Column("match_band", sa.String(length=32), nullable=False),
        sa.Column("dimension_scores", _json_col(), nullable=False),
        sa.Column("weights_used", _json_col(), nullable=False),
        sa.Column("unknown_dimensions", _json_col(), nullable=False),
        sa.Column("matching_skills", _json_col(), nullable=False),
        sa.Column("partial_skills", _json_col(), nullable=False),
        sa.Column("missing_skills", _json_col(), nullable=False),
        sa.Column("matching_experience", sa.Text(), nullable=True),
        sa.Column("experience_gap", sa.Text(), nullable=True),
        sa.Column("education_compatibility", sa.String(length=40), nullable=True),
        sa.Column("location_compatibility", sa.String(length=40), nullable=True),
        sa.Column("strengths", _json_col(), nullable=False),
        sa.Column("weaknesses", _json_col(), nullable=False),
        sa.Column("recommendations", _json_col(), nullable=False),
        sa.Column("evidence_map", _json_col(), nullable=False),
        sa.Column("explanation_source", sa.String(length=32), nullable=False),
        sa.Column("analyzed_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_ja_job_match_analyses_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ja_job_match_analyses")),
        info={"owner": "job_assistant"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_ja_job_match_analyses_job_ref_id"),
        "ja_job_match_analyses",
        ["job_ref_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_job_match_analyses_resume_id"),
        "ja_job_match_analyses",
        ["resume_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_job_match_analyses_resume_version_id"),
        "ja_job_match_analyses",
        ["resume_version_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_job_match_analyses_job_content_hash"),
        "ja_job_match_analyses",
        ["job_content_hash"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_job_match_analyses_user_id"),
        "ja_job_match_analyses",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_ja_match_cache_key",
        "ja_job_match_analyses",
        ["user_id", "resume_version_id", "job_content_hash", "config_version", "model_version"],
        unique=False,
    )

    op.create_table(
        "ja_ats_analyses",
        sa.Column("job_ref_id", sa.String(length=64), nullable=False),
        sa.Column("resume_id", sa.String(length=36), nullable=False),
        sa.Column("resume_version_id", sa.String(length=36), nullable=False),
        sa.Column("job_content_hash", sa.String(length=64), nullable=False),
        sa.Column("config_version", sa.String(length=32), nullable=False),
        sa.Column("model_version", sa.String(length=80), nullable=False),
        sa.Column("job_match_score", sa.Integer(), nullable=False),
        sa.Column("required_keyword_coverage", sa.Integer(), nullable=False),
        sa.Column("preferred_keyword_coverage", sa.Integer(), nullable=False),
        sa.Column("experience_match", sa.Integer(), nullable=True),
        sa.Column("education_match", sa.Integer(), nullable=True),
        sa.Column("resume_readability", sa.Integer(), nullable=False),
        sa.Column("estimated_ats_compatibility", sa.Integer(), nullable=False),
        sa.Column("missing_keywords", _json_col(), nullable=False),
        sa.Column("matched_keywords", _json_col(), nullable=False),
        sa.Column("formatting_risks", _json_col(), nullable=False),
        sa.Column("section_completeness", _json_col(), nullable=False),
        sa.Column("strengths", _json_col(), nullable=False),
        sa.Column("weaknesses", _json_col(), nullable=False),
        sa.Column("recommendations", _json_col(), nullable=False),
        sa.Column("formula_breakdown", _json_col(), nullable=False),
        sa.Column("analyzed_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_ja_ats_analyses_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ja_ats_analyses")),
        info={"owner": "job_assistant"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_ja_ats_analyses_job_ref_id"), "ja_ats_analyses", ["job_ref_id"], unique=False
    )
    op.create_index(
        op.f("ix_ja_ats_analyses_resume_id"), "ja_ats_analyses", ["resume_id"], unique=False
    )
    op.create_index(
        op.f("ix_ja_ats_analyses_resume_version_id"),
        "ja_ats_analyses",
        ["resume_version_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_ats_analyses_job_content_hash"),
        "ja_ats_analyses",
        ["job_content_hash"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_ats_analyses_user_id"), "ja_ats_analyses", ["user_id"], unique=False
    )
    op.create_index(
        "ix_ja_ats_cache_key",
        "ja_ats_analyses",
        ["user_id", "resume_version_id", "job_content_hash", "config_version", "model_version"],
        unique=False,
    )

    op.create_table(
        "ja_resume_improvements",
        sa.Column("resume_id", sa.String(length=36), nullable=False),
        sa.Column("resume_version_id", sa.String(length=36), nullable=False),
        sa.Column("job_ref_id", sa.String(length=64), nullable=False),
        sa.Column("job_title", sa.String(length=240), nullable=True),
        sa.Column("company_name", sa.String(length=160), nullable=True),
        sa.Column("suggestions", _json_col(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("applied_version_id", sa.String(length=36), nullable=True),
        sa.Column("model_version", sa.String(length=80), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_ja_resume_improvements_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ja_resume_improvements")),
        info={"owner": "job_assistant"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_ja_resume_improvements_resume_id"),
        "ja_resume_improvements",
        ["resume_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_resume_improvements_resume_version_id"),
        "ja_resume_improvements",
        ["resume_version_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_resume_improvements_job_ref_id"),
        "ja_resume_improvements",
        ["job_ref_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_ja_resume_improvements_user_id"),
        "ja_resume_improvements",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_ja_resume_improvements_user_id"), table_name="ja_resume_improvements")
    op.drop_index(op.f("ix_ja_resume_improvements_job_ref_id"), table_name="ja_resume_improvements")
    op.drop_index(
        op.f("ix_ja_resume_improvements_resume_version_id"), table_name="ja_resume_improvements"
    )
    op.drop_index(op.f("ix_ja_resume_improvements_resume_id"), table_name="ja_resume_improvements")
    op.drop_table("ja_resume_improvements")

    op.drop_index("ix_ja_ats_cache_key", table_name="ja_ats_analyses")
    op.drop_index(op.f("ix_ja_ats_analyses_user_id"), table_name="ja_ats_analyses")
    op.drop_index(op.f("ix_ja_ats_analyses_job_content_hash"), table_name="ja_ats_analyses")
    op.drop_index(op.f("ix_ja_ats_analyses_resume_version_id"), table_name="ja_ats_analyses")
    op.drop_index(op.f("ix_ja_ats_analyses_resume_id"), table_name="ja_ats_analyses")
    op.drop_index(op.f("ix_ja_ats_analyses_job_ref_id"), table_name="ja_ats_analyses")
    op.drop_table("ja_ats_analyses")

    op.drop_index("ix_ja_match_cache_key", table_name="ja_job_match_analyses")
    op.drop_index(op.f("ix_ja_job_match_analyses_user_id"), table_name="ja_job_match_analyses")
    op.drop_index(
        op.f("ix_ja_job_match_analyses_job_content_hash"), table_name="ja_job_match_analyses"
    )
    op.drop_index(
        op.f("ix_ja_job_match_analyses_resume_version_id"), table_name="ja_job_match_analyses"
    )
    op.drop_index(op.f("ix_ja_job_match_analyses_resume_id"), table_name="ja_job_match_analyses")
    op.drop_index(op.f("ix_ja_job_match_analyses_job_ref_id"), table_name="ja_job_match_analyses")
    op.drop_table("ja_job_match_analyses")

    op.drop_index(op.f("ix_ja_resume_versions_user_id"), table_name="ja_resume_versions")
    op.drop_index(
        op.f("ix_ja_resume_versions_tailored_for_job_id"), table_name="ja_resume_versions"
    )
    op.drop_index(op.f("ix_ja_resume_versions_sha256_hash"), table_name="ja_resume_versions")
    op.drop_index(op.f("ix_ja_resume_versions_resume_id"), table_name="ja_resume_versions")
    op.drop_table("ja_resume_versions")

    with op.batch_alter_table("ja_resumes", schema=None) as batch_op:
        for col in (
            "mime_type",
            "source_filename",
            "parse_status",
            "is_default",
            "active_version_id",
        ):
            batch_op.drop_column(col)
