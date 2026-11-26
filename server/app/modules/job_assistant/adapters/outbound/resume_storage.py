"""Secure user-scoped local blob storage for uploaded resume documents."""

from __future__ import annotations

import hashlib
import io
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path

from app.core.config.settings import LOCAL_STATE_DIR
from app.core.ids import new_id

ALLOWED_EXTENSIONS: dict[str, tuple[str, ...]] = {
    ".pdf": ("application/pdf", "application/octet-stream"),
    ".docx": (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/octet-stream",
        "application/zip",
    ),
    ".txt": ("text/plain", "application/octet-stream"),
    ".md": ("text/markdown", "text/plain", "application/octet-stream"),
}

MAX_RESUME_BYTES = 10 * 1024 * 1024  # 10 MB

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


class ResumeFileValidationError(ValueError):
    """Raised when an uploaded resume violates security, type, or size policy."""


@dataclass(frozen=True, slots=True)
class StoredResumeBlob:
    storage_key: str
    original_filename: str
    extension: str
    mime_type: str
    file_size_bytes: int
    sha256_hash: str


def sanitize_filename(filename: str) -> str:
    base = Path(filename or "resume.pdf").name
    cleaned = _SAFE_NAME_RE.sub("_", base).strip("._")
    if not cleaned:
        cleaned = "resume.txt"
    return cleaned[:180]


def validate_resume_bytes(
    *,
    filename: str,
    content_type: str | None,
    data: bytes,
    max_bytes: int = MAX_RESUME_BYTES,
) -> tuple[str, str, str]:
    """Validate file size, extension, magic bytes, and macro safety."""
    if not data:
        raise ResumeFileValidationError("Uploaded resume file is empty.")
    if len(data) > max_bytes:
        raise ResumeFileValidationError(
            f"Resume exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB."
        )

    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ResumeFileValidationError(
            f"Unsupported resume file type '{ext or '(none)'}'. "
            "Supported types: PDF, DOCX, TXT, MD."
        )

    declared_mime = (content_type or "").split(";", 1)[0].strip().lower()
    if ext == ".pdf":
        if not data.startswith(b"%PDF-"):
            raise ResumeFileValidationError("File content does not match PDF signature.")
        mime = "application/pdf"
    elif ext == ".docx":
        if not data.startswith(b"PK\x03\x04"):
            raise ResumeFileValidationError("File content does not match DOCX/ZIP signature.")
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                names = zf.namelist()
                if "word/document.xml" not in names:
                    raise ResumeFileValidationError("Archive is not a valid DOCX document.")
                # Reject VBA macros or embedded active scripts
                if any("vbaproject" in n.lower() or n.lower().endswith(".bin") for n in names):
                    raise ResumeFileValidationError(
                        "Macro-enabled or binary-embedded DOCX documents are not permitted."
                    )
        except zipfile.BadZipFile as err:
            raise ResumeFileValidationError("Corrupted DOCX archive.") from err
        mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    else:
        if b"\x00" in data[:4096]:
            raise ResumeFileValidationError("Binary content is not allowed in text resumes.")
        mime = declared_mime if declared_mime in ("text/plain", "text/markdown") else "text/plain"

    return safe_name, ext, mime


class LocalResumeBlobStore:
    """Stores original resume binaries per user under `server/var/ja/resumes/<user_id>/`."""

    def __init__(self, root_dir: Path | None = None) -> None:
        self._root = (root_dir or (LOCAL_STATE_DIR / "ja" / "resumes")).resolve()
        self._root.mkdir(parents=True, exist_ok=True)

    def _user_dir(self, user_id: str) -> Path:
        safe_user = _SAFE_NAME_RE.sub("_", user_id)
        if not safe_user or safe_user in (".", ".."):
            raise ResumeFileValidationError("Invalid user identifier.")
        target = (self._root / safe_user).resolve()
        if not target.is_relative_to(self._root):
            raise ResumeFileValidationError("Invalid storage path.")
        target.mkdir(parents=True, exist_ok=True)
        return target

    def save(
        self,
        user_id: str,
        *,
        filename: str,
        content_type: str | None,
        data: bytes,
    ) -> StoredResumeBlob:
        safe_name, ext, mime = validate_resume_bytes(
            filename=filename,
            content_type=content_type,
            data=data,
        )
        digest = hashlib.sha256(data).hexdigest()
        user_dir = self._user_dir(user_id)
        blob_name = f"{new_id()}{ext}"
        dest = (user_dir / blob_name).resolve()
        if not dest.is_relative_to(user_dir):
            raise ResumeFileValidationError("Invalid target path.")
        dest.write_bytes(data)
        rel_key = f"{user_dir.name}/{blob_name}"
        return StoredResumeBlob(
            storage_key=rel_key,
            original_filename=safe_name,
            extension=ext,
            mime_type=mime,
            file_size_bytes=len(data),
            sha256_hash=digest,
        )

    def read(self, user_id: str, storage_key: str) -> bytes:
        user_dir = self._user_dir(user_id)
        target = (self._root / storage_key).resolve()
        if not target.is_relative_to(user_dir) or not target.is_file():
            raise FileNotFoundError("Resume file not found.")
        return target.read_bytes()
