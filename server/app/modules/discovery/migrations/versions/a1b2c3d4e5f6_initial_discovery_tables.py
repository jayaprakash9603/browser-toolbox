"""initial discovery tables

Revision ID: a1b2c3d4e5f6
Revises:
Create Date: 2026-11-25 18:45:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

from app.core.db import base as app_types

revision: str = "a1b2c3d4e5f6"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = ("discovery",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "disc_saved_searches",
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("source", sa.String(length=40), nullable=False),
        sa.Column("query", sa.String(length=240), nullable=False),
        sa.Column("filters", sa.JSON().with_variant(mysql.JSON(), "mysql"), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_saved_searches_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_saved_searches")),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_disc_saved_searches_user_id"), "disc_saved_searches", ["user_id"], unique=False
    )

    op.create_table(
        "disc_listings",
        sa.Column("source", sa.String(length=40), nullable=False),
        sa.Column("external_id", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=240), nullable=False),
        sa.Column("company", sa.String(length=160), nullable=True),
        sa.Column("location", sa.String(length=160), nullable=True),
        sa.Column("url", sa.Text(), nullable=True),
        sa.Column("dedupe_hash", sa.String(length=64), nullable=False),
        sa.Column("posted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("raw", sa.JSON().with_variant(mysql.JSON(), "mysql"), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_listings_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_listings")),
        sa.UniqueConstraint("user_id", "dedupe_hash", name=op.f("uq_disc_listings_user_hash")),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(op.f("ix_disc_listings_dedupe_hash"), "disc_listings", ["dedupe_hash"])
    op.create_index(op.f("ix_disc_listings_source"), "disc_listings", ["source"])
    op.create_index(op.f("ix_disc_listings_user_id"), "disc_listings", ["user_id"])

    op.create_table(
        "disc_watchlist",
        sa.Column("listing_id", sa.String(length=36), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["listing_id"],
            ["disc_listings.id"],
            name=op.f("fk_disc_watchlist_listing_id_disc_listings"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_disc_watchlist_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_disc_watchlist")),
        sa.UniqueConstraint("user_id", "listing_id", name=op.f("uq_disc_watchlist_user_listing")),
        info={"owner": "discovery"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(op.f("ix_disc_watchlist_user_id"), "disc_watchlist", ["user_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_disc_watchlist_user_id"), table_name="disc_watchlist")
    op.drop_table("disc_watchlist")
    op.drop_index(op.f("ix_disc_listings_user_id"), table_name="disc_listings")
    op.drop_index(op.f("ix_disc_listings_source"), table_name="disc_listings")
    op.drop_index(op.f("ix_disc_listings_dedupe_hash"), table_name="disc_listings")
    op.drop_table("disc_listings")
    op.drop_index(op.f("ix_disc_saved_searches_user_id"), table_name="disc_saved_searches")
    op.drop_table("disc_saved_searches")
