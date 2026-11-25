from __future__ import annotations

import os

import pytest

pytest.importorskip("testcontainers")


@pytest.mark.integration
def test_mysql_migrations_and_health() -> None:
    if os.getenv("CI") != "true" and os.getenv("BT_MYSQL_INTEGRATION") != "1":
        pytest.skip("set BT_MYSQL_INTEGRATION=1 or run in CI")
    from fastapi.testclient import TestClient
    from testcontainers.mysql import MySqlContainer

    from app.core.config import DatabaseSection, ModuleSection, Settings
    from app.core.db import Database
    from app.core.db.migrations import upgrade
    from app.main import create_app

    with MySqlContainer("mysql:8.4") as mysql:
        url = (
            f"mysql+aiomysql://{mysql.username}:{mysql.password}@"
            f"{mysql.get_container_host_ip()}:{mysql.get_exposed_port(3306)}/{mysql.dbname}"
        )
        database = Database(url, DatabaseSection())
        try:
            import asyncio

            asyncio.run(upgrade(database, "heads"))
        finally:
            import asyncio

            asyncio.run(database.dispose())

        settings = Settings(
            app={"env": "test", "public_url": "http://testserver"},  # type: ignore[arg-type]
            database={"url": url, "auto_schema": "none"},  # type: ignore[arg-type]
            mail={"provider": "memory"},  # type: ignore[arg-type]
            modules={"admin": ModuleSection(enabled=True)},
        )
        with TestClient(create_app(settings)) as api:
            assert api.get("/api/v1/meta/health").json()["status"] == "ok"
