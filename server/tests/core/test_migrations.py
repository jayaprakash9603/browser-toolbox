from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import Connection

from app.core.config import DatabaseSection
from app.core.db import Database
from app.core.db.base import Base
from app.core.db.migrations import alembic_config
from app.core.db.models import import_all_models


@pytest.mark.asyncio
async def test_alembic_heads_match_models() -> None:
    import_all_models()
    with tempfile.TemporaryDirectory() as scratch:
        url = f"sqlite+aiosqlite:///{(Path(scratch) / 'migrations.db').as_posix()}"
        database = Database(url, DatabaseSection())
        config = alembic_config(url)

        def upgrade(connection: Connection) -> None:
            config.attributes["connection"] = connection
            command.upgrade(config, "heads")

        def diff(connection: Connection) -> list[Any]:
            context = MigrationContext.configure(connection)
            return list(compare_metadata(context, Base.metadata))

        try:
            async with database.engine.begin() as connection:
                await connection.run_sync(upgrade)
            async with database.engine.connect() as connection:
                diffs = await connection.run_sync(diff)
        finally:
            await database.dispose()

    assert not diffs, diffs[:5]
