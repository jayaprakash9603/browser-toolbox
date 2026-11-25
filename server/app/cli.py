"""Operator commands: `python -m app.cli <command>`."""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import getpass
import json
import os
import secrets
import sys
import tempfile
from collections.abc import AsyncIterator, Sequence
from pathlib import Path
from typing import Any, cast

from app.core.config import ConfigFileError, Settings, load_settings, with_local_defaults
from app.core.plugins import ModuleGraphError, discover_modules, plan_modules


def _settings() -> Settings:
    return with_local_defaults(load_settings())


def _fail(message: str) -> int:
    print(message, file=sys.stderr)
    return 1


@contextlib.asynccontextmanager
async def _running_app(settings: Settings | None = None) -> AsyncIterator[Any]:
    """Builds the app and runs its startup (schema per database.auto_schema, modules) without
    serving HTTP, so commands use the same services the API uses."""
    from app.main import create_app

    app = create_app(settings or _settings())
    async with app.router.lifespan_context(app):
        yield app


# modules / serve ------------------------------------------------------------------------------


def _modules(_: argparse.Namespace) -> int:
    try:
        plan = plan_modules(discover_modules(), load_settings())
    except (ModuleGraphError, ConfigFileError) as error:
        return _fail(str(error))
    for plugin in plan.enabled:
        print(f"enabled  {plugin.info.id:<20} {plugin.info.version}")
    for info in plan.dormant:
        print(f"dormant  {info.id:<20} {info.version}")
    return 0


def _serve(args: argparse.Namespace) -> int:
    import uvicorn

    settings = load_settings()
    uvicorn.run(
        "app.main:create_app",
        factory=True,
        host=args.host or settings.http.host,
        port=args.port or settings.http.port,
        reload=args.reload,
        proxy_headers=bool(settings.http.trusted_proxies),
        forwarded_allow_ips=",".join(settings.http.trusted_proxies) or None,
    )
    return 0


# database -------------------------------------------------------------------------------------


def _database_url(settings: Settings) -> str:
    if settings.database.url is None:
        raise ConfigFileError("database.url is not set")
    return settings.database.url.get_secret_value()


def _migrate(args: argparse.Namespace) -> int:
    from app.core.db import Database
    from app.core.db.migrations import upgrade
    from app.core.db.models import import_all_models

    settings = _settings()
    import_all_models()
    database = Database(_database_url(settings), settings.database)

    async def run() -> None:
        try:
            await upgrade(database, args.target)
        finally:
            await database.dispose()

    asyncio.run(run())
    print(f"database upgraded to {args.target}")
    return 0


def _revision(args: argparse.Namespace) -> int:
    """Autogenerates a migration for one owner (core or a module) against a scratch SQLite
    database that is first upgraded to the current heads."""
    from alembic import command
    from alembic.script import ScriptDirectory
    from sqlalchemy import Connection

    from app.core.config import DatabaseSection
    from app.core.db import Database
    from app.core.db.migrations import alembic_config, upgrade, version_directory
    from app.core.db.models import import_all_models

    owner: str = args.owner
    directory = version_directory(owner)
    directory.mkdir(parents=True, exist_ok=True)
    import_all_models()

    with tempfile.TemporaryDirectory() as scratch:
        url = f"sqlite+aiosqlite:///{(Path(scratch) / 'scratch.db').as_posix()}"
        database = Database(url, DatabaseSection())
        script = ScriptDirectory.from_config(alembic_config(url))
        has_branch = any(owner in (rev.branch_labels or ()) for rev in script.walk_revisions())
        depends_on = [f"{dep}@head" for dep in args.depends_on] or None

        def generate(connection: Connection) -> None:
            config = alembic_config(url, owner=owner)
            config.attributes["connection"] = connection
            command.revision(
                config,
                message=args.message,
                autogenerate=not args.empty,
                head=f"{owner}@head" if has_branch else "base",
                branch_label=None if has_branch else owner,
                version_path=directory.as_posix(),
                # Alembic accepts a list here although its annotation says str.
                depends_on=cast(Any, depends_on if not has_branch else None),
            )

        async def run() -> None:
            try:
                await upgrade(database, "heads")
                async with database.engine.begin() as connection:
                    await connection.run_sync(generate)
            finally:
                await database.dispose()

        asyncio.run(run())
    print(f"revision written to {directory}")
    return 0


# admin ----------------------------------------------------------------------------------------


def _bootstrap(args: argparse.Namespace) -> int:
    from app.modules.audit.api import AUDIT, AuditRecord
    from app.modules.auth.api import BOOTSTRAP, WeakBootstrapSecret, token_problems

    password: str | None = None
    token: str | None = None
    if args.from_env:
        email = os.environ.get("BT_BOOTSTRAP_ADMIN_EMAIL", "").strip()
        token = os.environ.get("BT_BOOTSTRAP_ADMIN_TOKEN", "")
        if not email or not token:
            return _fail("set BT_BOOTSTRAP_ADMIN_EMAIL and BT_BOOTSTRAP_ADMIN_TOKEN")
        problems = token_problems(token)
        if problems:
            return _fail("BT_BOOTSTRAP_ADMIN_TOKEN is too weak: " + "; ".join(problems))
    else:
        if not sys.stdin.isatty():
            return _fail("no terminal: run interactively or use --from-env")
        email = (args.email or input("Administrator email: ")).strip()
        password = getpass.getpass("Password: ")
        if getpass.getpass("Repeat password: ") != password:
            return _fail("the passwords do not match")

    async def run() -> int:
        async with _running_app() as app:
            container = app.state.container
            if not container.has(BOOTSTRAP):
                return _fail("the auth module is not enabled")
            try:
                result = await container.resolve(BOOTSTRAP).run(
                    email=email, password=password, token=token
                )
            except WeakBootstrapSecret as error:
                return _fail(str(error))
            await container.resolve(AUDIT).record(
                AuditRecord(
                    action="admin.bootstrap",
                    actor_type="cli",
                    target_type="user" if result.user_id else None,
                    target_id=result.user_id,
                    outcome="denied" if result.outcome == "refused" else "success",
                    metadata={"outcome": result.outcome, "mode": "token" if token else "password"},
                )
            )
            print(result.message)
            if (
                token
                and result.expires_at
                and result.outcome in ("created", "promoted", "reissued")
            ):
                print(
                    "Sign in with the token before "
                    f"{result.expires_at.isoformat(timespec='minutes')}; you will be asked to "
                    "choose a new password. The token works once."
                )
            return 1 if result.outcome == "refused" else 0

    return asyncio.run(run())


def _generate_token(_: argparse.Namespace) -> int:
    print(secrets.token_urlsafe(32))
    return 0


# openapi / doctor -----------------------------------------------------------------------------


def openapi_document(*, all_modules: bool = True) -> dict[str, Any]:
    from app.core.config import ModuleSection
    from app.main import create_app

    modules = (
        {plugin.info.id: ModuleSection(enabled=True) for plugin in discover_modules()}
        if all_modules
        else {}
    )
    settings = with_local_defaults(
        Settings(
            app={"env": "test"},  # type: ignore[arg-type]
            database={"auto_schema": "none"},  # type: ignore[arg-type]
            mail={"provider": "memory"},  # type: ignore[arg-type]
            modules=modules,
        )
    )
    document: dict[str, Any] = create_app(settings).openapi()
    return document


def _openapi(args: argparse.Namespace) -> int:
    text = json.dumps(openapi_document(all_modules=not args.enabled_only), indent=2, sort_keys=True)
    if args.out:
        Path(args.out).write_text(text + "\n", encoding="utf-8")
        print(f"wrote {args.out}")
    else:
        print(text)
    return 0


def _doctor(_: argparse.Namespace) -> int:
    from alembic.runtime.migration import MigrationContext
    from alembic.script import ScriptDirectory
    from sqlalchemy import Connection

    from app.core.config import deployment_problems
    from app.core.db import Database
    from app.core.db.migrations import alembic_config

    problems: list[str] = []
    try:
        settings = _settings()
    except ConfigFileError as error:
        return _fail(f"configuration: {error}")
    print(f"environment     {settings.app.env}")
    problems.extend(deployment_problems(settings))
    try:
        plan = plan_modules(discover_modules(), settings)
        print("modules         " + ", ".join(p.info.id for p in plan.enabled))
    except ModuleGraphError as error:
        problems.extend(error.problems)
    print(f"mail provider   {settings.mail.provider}")
    print(f"queue backend   {settings.queue.backend} (run_in_api={settings.queue.run_in_api})")

    url = _database_url(settings)
    database = Database(url, settings.database)

    def current_heads(connection: Connection) -> set[str]:
        return set(MigrationContext.configure(connection).get_current_heads())

    async def check() -> None:
        try:
            if not await database.ping():
                problems.append("database: not reachable")
                return
            print(f"database        reachable ({database.dialect})")
            async with database.engine.connect() as connection:
                current = await connection.run_sync(current_heads)
            expected = set(ScriptDirectory.from_config(alembic_config(url)).get_heads())
            if current != expected and settings.database.auto_schema != "create_all":
                problems.append("database: migrations pending; run `python -m app.cli migrate`")
        finally:
            await database.dispose()

    asyncio.run(check())
    for problem in problems:
        print(f"problem         {problem}", file=sys.stderr)
    print("ok" if not problems else f"{len(problems)} problem(s)")
    return 1 if problems else 0


# parser ---------------------------------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(dest="command", required=True)

    modules = commands.add_parser("modules", help="validate configuration and list modules")
    modules.set_defaults(handler=_modules)

    serve = commands.add_parser("serve", help="run the API server")
    serve.add_argument("--host")
    serve.add_argument("--port", type=int)
    serve.add_argument("--reload", action="store_true")
    serve.set_defaults(handler=_serve)

    migrate = commands.add_parser("migrate", help="apply database migrations (release step)")
    migrate.add_argument("--target", default="heads")
    migrate.set_defaults(handler=_migrate)

    db = commands.add_parser("db", help="migration authoring")
    db_commands = db.add_subparsers(dest="db_command", required=True)
    revision = db_commands.add_parser("revision", help="autogenerate a migration for one owner")
    revision.add_argument("--owner", required=True, help="core or a module id")
    revision.add_argument("-m", "--message", required=True)
    revision.add_argument(
        "--depends-on", action="append", default=[], help="owner whose head this needs"
    )
    revision.add_argument("--empty", action="store_true", help="write an empty revision")
    revision.set_defaults(handler=_revision)

    admin = commands.add_parser("admin", help="administrator setup")
    admin_commands = admin.add_subparsers(dest="admin_command", required=True)
    bootstrap = admin_commands.add_parser("bootstrap", help="create the first administrator")
    bootstrap.add_argument("--email", help="administrator email (interactive mode)")
    bootstrap.add_argument(
        "--from-env",
        action="store_true",
        help="read BT_BOOTSTRAP_ADMIN_EMAIL and a one-time BT_BOOTSTRAP_ADMIN_TOKEN",
    )
    bootstrap.set_defaults(handler=_bootstrap)
    token = admin_commands.add_parser("generate-token", help="print a strong one-time token")
    token.set_defaults(handler=_generate_token)

    openapi = commands.add_parser("openapi", help="write the OpenAPI document")
    openapi.add_argument("--out")
    openapi.add_argument("--enabled-only", action="store_true", help="only enabled modules")
    openapi.set_defaults(handler=_openapi)

    doctor = commands.add_parser("doctor", help="check configuration, database and migrations")
    doctor.set_defaults(handler=_doctor)
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    handler = args.handler
    try:
        result: int = handler(args)
    except (ConfigFileError, ModuleGraphError) as error:
        return _fail(str(error))
    return result


if __name__ == "__main__":
    raise SystemExit(main())
