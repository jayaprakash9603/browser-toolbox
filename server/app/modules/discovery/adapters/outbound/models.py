from __future__ import annotations

from datetime import datetime
from typing import Any, ClassVar

from sqlalchemy import Boolean, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import (
    ID_LENGTH,
    Base,
    EntityMixin,
    IdMixin,
    JsonType,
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
