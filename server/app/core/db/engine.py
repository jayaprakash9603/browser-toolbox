from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from sqlalchemy import Connection, event, text
from sqlalchemy.engine.interfaces import DBAPIConnection
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import ConnectionPoolEntry, StaticPool

from app.core.config import DatabaseSection

MYSQL_INIT = (
    "SET time_zone = '+00:00', "
    "sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION,ONLY_FULL_GROUP_BY'"
)
SQLITE_BEGIN = "sqlite_begin"
SQLITE_BUSY_TIMEOUT_MS = 10_000


def _sqlite_foreign_keys(dbapi_connection: DBAPIConnection, _: ConnectionPoolEntry) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def _sqlite_connect(dbapi_connection: DBAPIConnection, _: ConnectionPoolEntry) -> None:
    # pysqlite's implicit transactions break SAVEPOINT; `_sqlite_begin` emits BEGIN instead.
    dbapi_connection.isolation_level = None
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute(f"PRAGMA busy_timeout={SQLITE_BUSY_TIMEOUT_MS}")
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.close()


def _sqlite_begin(connection: Connection) -> None:
    # Writers take the database lock up front so concurrent read-then-write transactions queue
    # behind the busy timeout instead of failing with SQLITE_BUSY_SNAPSHOT.
    mode = connection.get_execution_options().get(SQLITE_BEGIN, "DEFERRED")
    connection.exec_driver_sql(f"BEGIN {mode}")


class Database:
    """One async engine per process plus a session factory. MySQL is the supported baseline;
    SQLite (aiosqlite) backs fast tests and a zero-setup development fallback.

    `sessions` is for reads, `write_sessions` for units of work. They differ only on SQLite,
    where writers must serialize; a transaction must not open another writing one while it is
    still open (SQLite has one write lock per database)."""

    def __init__(self, url: str, section: DatabaseSection | None = None) -> None:
        section = section or DatabaseSection()
        self.url = url
        kwargs: dict[str, Any] = {"echo": section.echo}
        if url.startswith("sqlite"):
            kwargs["connect_args"] = {"check_same_thread": False}
            if ":memory:" in url:
                kwargs["poolclass"] = StaticPool
        else:
            kwargs.update(
                pool_size=section.pool_size,
                max_overflow=section.max_overflow,
                pool_recycle=section.pool_recycle_s,
                pool_timeout=section.pool_timeout_s,
                pool_pre_ping=True,
            )
            if url.startswith("mysql"):
                kwargs["connect_args"] = {"init_command": MYSQL_INIT, "charset": "utf8mb4"}
        self.engine: AsyncEngine = create_async_engine(url, **kwargs)
        writer = self.engine
        if self.dialect == "sqlite" and ":memory:" in url:
            # One shared connection: fine for single-session scripts, not for a serving app.
            event.listen(self.engine.sync_engine, "connect", _sqlite_foreign_keys)
        elif self.dialect == "sqlite":
            event.listen(self.engine.sync_engine, "connect", _sqlite_connect)
            event.listen(self.engine.sync_engine, "begin", _sqlite_begin)
            writer = self.engine.execution_options(**{SQLITE_BEGIN: "IMMEDIATE"})
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False, autoflush=False)
        self.write_sessions = async_sessionmaker(writer, expire_on_commit=False, autoflush=False)

    @property
    def dialect(self) -> str:
        return self.engine.dialect.name

    @asynccontextmanager
    async def session(self) -> AsyncIterator[AsyncSession]:
        async with self.sessions() as session:
            yield session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[AsyncSession]:
        async with self.write_sessions() as session, session.begin():
            yield session

    async def ping(self) -> bool:
        try:
            async with self.engine.connect() as connection:
                await connection.execute(text("SELECT 1"))
        except Exception:
            return False
        return True

    async def dispose(self) -> None:
        await self.engine.dispose()
