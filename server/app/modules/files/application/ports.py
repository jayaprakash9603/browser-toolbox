from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from app.core.ports import RepoKey


@dataclass(frozen=True, slots=True)
class UploadRecord:
    id: str
    filename: str
    content_type: str
    size_bytes: int
    storage_key: str
    status: str
    created_at: datetime


class FilesRepository(Protocol):
    async def create_upload(
        self,
        user_id: str,
        filename: str,
        content_type: str,
        size_bytes: int,
        storage_key: str,
    ) -> UploadRecord: ...

    async def get_upload(self, user_id: str, upload_id: str) -> UploadRecord: ...


FILES_REPO = RepoKey[FilesRepository]("files.repository")
