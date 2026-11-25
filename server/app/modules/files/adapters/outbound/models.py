from __future__ import annotations

from typing import ClassVar

from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, EntityMixin, UserOwnedMixin


class FilesBase(Base):
    __abstract__ = True
    __owner__: ClassVar[str] = "files"


class FileUploadRow(EntityMixin, UserOwnedMixin, FilesBase):
    __tablename__ = "fi_uploads"

    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(120), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
