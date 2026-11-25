"""Local-only conveniences: generated development secrets and the SQLite fallback database.

Never used in staging or production, where `deployment_problems` requires real values."""

from __future__ import annotations

import atexit
import base64
import contextlib
import json
import os
import secrets
import shutil
import tempfile
import uuid
from pathlib import Path

from pydantic import SecretStr

from app.core.config.settings import LOCAL_STATE_DIR, Settings

_SECRET_FIELDS = ("jwt_secret", "cursor_secret", "token_pepper", "encryption_keys")
_process_secrets: dict[str, str] | None = None
_scratch_dir: Path | None = None


def generate_secrets() -> dict[str, str]:
    key = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode().rstrip("=")
    return {
        "jwt_secret": secrets.token_urlsafe(48),
        "cursor_secret": secrets.token_urlsafe(48),
        "token_pepper": secrets.token_urlsafe(48),
        "encryption_keys": f"local1:{key}",
    }


def _persisted(path: Path) -> dict[str, str]:
    if path.is_file():
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and all(isinstance(data.get(f), str) for f in _SECRET_FIELDS):
            return {field: str(data[field]) for field in _SECRET_FIELDS}
    values = generate_secrets()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(values, indent=2), encoding="utf-8")
    with contextlib.suppress(OSError):  # Windows ignores POSIX modes
        os.chmod(path, 0o600)
    return values


def _scratch_database() -> Path:
    """A fresh SQLite file per app in tests. In-memory SQLite shares one connection between
    concurrent sessions, which breaks transactions once background loops run."""
    global _scratch_dir
    if _scratch_dir is None:
        _scratch_dir = Path(tempfile.mkdtemp(prefix="browser-toolbox-test-"))
        atexit.register(shutil.rmtree, _scratch_dir, ignore_errors=True)
    return _scratch_dir / f"{uuid.uuid4().hex}.db"


def with_local_defaults(settings: Settings, state_dir: Path = LOCAL_STATE_DIR) -> Settings:
    """Fills missing secrets and the database URL for development (persisted under server/var so
    sessions survive restarts) and tests (random per process)."""
    global _process_secrets
    env = settings.app.env
    if env not in ("development", "test"):
        return settings

    security = settings.security
    missing = [field for field in _SECRET_FIELDS if getattr(security, field) is None]
    if missing:
        if env == "development":
            values = _persisted(state_dir / "dev-secrets.json")
        else:
            _process_secrets = _process_secrets or generate_secrets()
            values = _process_secrets
        security = security.model_copy(
            update={field: SecretStr(values[field]) for field in missing}
        )

    database = settings.database
    if database.url is None:
        if env == "development":
            state_dir.mkdir(parents=True, exist_ok=True)
            url = f"sqlite+aiosqlite:///{(state_dir / 'dev.db').as_posix()}"
        else:
            url = f"sqlite+aiosqlite:///{_scratch_database().as_posix()}"
        database = database.model_copy(update={"url": SecretStr(url)})

    updated = settings.model_copy(update={"security": security, "database": database})
    updated._file_data = dict(settings.file_data)
    return updated
