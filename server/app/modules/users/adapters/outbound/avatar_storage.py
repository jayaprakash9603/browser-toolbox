"""User-scoped avatar blobs under `server/var/avatars/`."""

from __future__ import annotations

from pathlib import Path

from app.core.config.settings import LOCAL_STATE_DIR
from app.modules.users.domain.users import AvatarValidationError

MAX_AVATAR_BYTES = 5 * 1024 * 1024
ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def sniff_avatar(data: bytes, content_type: str | None) -> tuple[str, str]:
    if not data:
        raise AvatarValidationError("Uploaded photo is empty.")
    if len(data) > MAX_AVATAR_BYTES:
        raise AvatarValidationError("Photos must be 5 MB or smaller.")
    declared = (content_type or "").split(";", 1)[0].strip().lower()
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", ".png"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp", ".webp"
    if declared in ALLOWED_TYPES:
        return declared, ALLOWED_TYPES[declared]
    raise AvatarValidationError("Use a PNG, JPG, or WebP photo.")


class LocalAvatarStore:
    def __init__(self, root_dir: Path | None = None) -> None:
        self._root = (root_dir or (LOCAL_STATE_DIR / "avatars")).resolve()
        self._root.mkdir(parents=True, exist_ok=True)

    def _path(self, user_id: str, suffix: str) -> Path:
        safe = "".join(ch for ch in user_id if ch.isalnum() or ch in "-_")
        if not safe:
            raise AvatarValidationError("Invalid user identifier.")
        return (self._root / f"{safe}{suffix}").resolve()

    def save(self, user_id: str, *, content_type: str | None, data: bytes) -> str:
        mime, suffix = sniff_avatar(data, content_type)
        self.clear(user_id)
        dest = self._path(user_id, suffix)
        if not dest.is_relative_to(self._root):
            raise AvatarValidationError("Invalid storage path.")
        dest.write_bytes(data)
        return f"upload:{suffix.lstrip('.')}|{mime}"

    def read(self, user_id: str, marker: str) -> tuple[bytes, str]:
        kind, _, mime = marker.partition("|")
        suffix = f".{kind.split(':', 1)[-1]}" if kind.startswith("upload:") else ".jpg"
        path = self._path(user_id, suffix)
        if not path.is_file():
            raise FileNotFoundError("Avatar not found.")
        return path.read_bytes(), mime or "image/jpeg"

    def clear(self, user_id: str) -> None:
        for suffix in (".jpg", ".jpeg", ".png", ".webp"):
            path = self._path(user_id, suffix)
            if path.is_file():
                path.unlink()
