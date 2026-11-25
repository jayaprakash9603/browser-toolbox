from __future__ import annotations

from datetime import datetime
from typing import ClassVar

from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, EntityMixin, UserOwnedMixin, UTCDateTime


class NotificationsBase(Base):
    __abstract__ = True
    __owner__: ClassVar[str] = "notifications"


class NotificationRow(EntityMixin, UserOwnedMixin, NotificationsBase):
    __tablename__ = "ntf_notifications"

    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    read_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), default=None)
