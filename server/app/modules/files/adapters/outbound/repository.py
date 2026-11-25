from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import utcnow
from app.core.db.repository import get_owned
from app.core.ports import NotFound
from app.modules.files.adapters.outbound.models import FileUploadRow
from app.modules.files.application.ports import UploadRecord


class SqlFilesRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_upload(
        self,
        user_id: str,
        filename: str,
        content_type: str,
        size_bytes: int,
        storage_key: str,
    ) -> UploadRecord:
        now = utcnow()
        row = FileUploadRow(
            user_id=user_id,
            filename=filename,
            content_type=content_type,
            size_bytes=size_bytes,
            storage_key=storage_key,
            status="pending",
            created_at=now,
            updated_at=now,
        )
        self._session.add(row)
        await self._session.flush()
        return _row(row)

    async def get_upload(self, user_id: str, upload_id: str) -> UploadRecord:
        row = await get_owned(self._session, FileUploadRow, user_id, upload_id)
        if row is None:
            raise NotFound("upload not found")
        return _row(row)


def _row(row: FileUploadRow) -> UploadRecord:
    return UploadRecord(
        id=row.id,
        filename=row.filename,
        content_type=row.content_type,
        size_bytes=row.size_bytes,
        storage_key=row.storage_key,
        status=row.status,
        created_at=row.created_at,
    )
