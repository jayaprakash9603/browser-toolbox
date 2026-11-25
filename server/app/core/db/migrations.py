"""Alembic wiring: one version branch for the core and one per module.

Always drive Alembic through `python -m app.cli db ...` so every installed module's
`migrations/versions` directory is on the version path."""

from __future__ import annotations

import os
from collections.abc import Iterable
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Connection

from app.core.config import SERVER_ROOT
from app.core.db.base import Base
from app.core.db.engine import Database

CORE_VERSIONS = SERVER_ROOT / "app" / "core" / "db" / "migrations" / "versions"
MODULES_ROOT = SERVER_ROOT / "app" / "modules"
SCRIPT_LOCATION = SERVER_ROOT / "alembic"


def version_directories(module_ids: Iterable[str] | None = None) -> list[Path]:
    directories = [CORE_VERSIONS]
    wanted = set(module_ids) if module_ids is not None else None
    for path in sorted(MODULES_ROOT.glob("*/migrations/versions")):
        if wanted is None or path.parents[1].name in wanted:
            directories.append(path)
    return directories


def version_directory(owner: str) -> Path:
    return CORE_VERSIONS if owner == "core" else MODULES_ROOT / owner / "migrations" / "versions"


def alembic_config(url: str, *, owner: str | None = None) -> Config:
    config = Config()
    config.set_main_option("script_location", SCRIPT_LOCATION.as_posix())
    config.set_main_option("path_separator", "os")
    config.set_main_option(
        "version_locations",
        os.pathsep.join(path.as_posix() for path in version_directories()),
    )
    config.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    if owner is not None:
        config.attributes["owner"] = owner
    return config


def _upgrade(connection: Connection, url: str, target: str) -> None:
    config = alembic_config(url)
    config.attributes["connection"] = connection
    command.upgrade(config, target)


def _downgrade(connection: Connection, url: str, target: str) -> None:
    config = alembic_config(url)
    config.attributes["connection"] = connection
    command.downgrade(config, target)


async def upgrade(db: Database, target: str = "heads") -> None:
    async with db.engine.begin() as connection:
        await connection.run_sync(_upgrade, db.url, target)


async def downgrade(db: Database, target: str) -> None:
    async with db.engine.begin() as connection:
        await connection.run_sync(_downgrade, db.url, target)


async def create_all(db: Database) -> None:
    async with db.engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
