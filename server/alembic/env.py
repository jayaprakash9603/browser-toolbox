"""Alembic environment. Run through `python -m app.cli db ...`, which passes a connection and the
version locations of every installed module."""

from __future__ import annotations

import asyncio
from typing import Any

from alembic import context
from sqlalchemy import Connection, pool
from sqlalchemy.ext.asyncio import async_engine_from_config

from app.core.db.base import Base
from app.core.db.models import import_all_models

config = context.config
import_all_models()
target_metadata = Base.metadata
OWNER: str | None = config.attributes.get("owner") or context.get_x_argument(
    as_dictionary=True
).get("owner")


def _owner_of(name: str | None) -> str | None:
    table = target_metadata.tables.get(name or "")
    owner = None if table is None else table.info.get("owner")
    return owner if isinstance(owner, str) else None


def include_object(
    obj: Any, name: str | None, type_: str, reflected: bool, compare_to: Any
) -> bool:
    if type_ != "table":
        return True
    if name == "alembic_version":
        return False
    owner = _owner_of(name)
    if owner is None:
        # Never autogenerate drops for tables this codebase does not declare.
        return False
    return OWNER is None or owner == OWNER


def _configure(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        include_object=include_object,
        compare_type=True,
        render_as_batch=connection.dialect.name == "sqlite",
        user_module_prefix="app_types.",
    )


def _run(connection: Connection) -> None:
    _configure(connection)
    with context.begin_transaction():
        context.run_migrations()


async def _run_async() -> None:
    engine = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    async with engine.connect() as connection:
        await connection.run_sync(_run)
    await engine.dispose()


def run_migrations_online() -> None:
    connection = config.attributes.get("connection")
    if connection is not None:
        _run(connection)
    else:
        asyncio.run(_run_async())


if context.is_offline_mode():
    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
        target_metadata=target_metadata,
        include_object=include_object,
        literal_binds=True,
        user_module_prefix="app_types.",
    )
    with context.begin_transaction():
        context.run_migrations()
else:
    run_migrations_online()
