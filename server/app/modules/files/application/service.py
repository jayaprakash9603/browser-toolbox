from __future__ import annotations

from app.core.clock import utcnow
from app.core.ids import new_id
from app.core.ports import UowFactory
from app.modules.files.application.ports import FILES_REPO, UploadRecord


class FilesService:
    def __init__(self, uow: UowFactory, public_url: str) -> None:
        self._uow = uow
        self._public_url = public_url.rstrip("/")

    async def create_presigned(
        self,
        user_id: str,
        filename: str,
        content_type: str,
        size_bytes: int,
    ) -> dict[str, object]:
        upload_id = new_id()
        storage_key = f"uploads/{user_id}/{upload_id}/{filename}"
        async with self._uow() as work:
            record = await work.repo(FILES_REPO).create_upload(
                user_id, filename, content_type, size_bytes, storage_key
            )
            await work.commit()
        expires = int(utcnow().timestamp()) + 900
        url = f"{self._public_url}/api/v1/files/stub-upload/{record.id}?token=dev"
        return {
            "upload_id": record.id,
            "method": "PUT",
            "url": url,
            "headers": {"Content-Type": content_type},
            "expires_at": expires,
            "status": "stub",
        }

    async def metadata(self, user_id: str, upload_id: str) -> UploadRecord:
        async with self._uow() as work:
            row = await work.repo(FILES_REPO).get_upload(user_id, upload_id)
            await work.commit()
            return row
