"""Operator commands: `python -m app.cli <command>`."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence

from app.core.config import ConfigFileError, load_settings
from app.core.plugins import ModuleGraphError, discover_modules, plan_modules


def _modules(_: argparse.Namespace) -> int:
    try:
        plan = plan_modules(discover_modules(), load_settings())
    except (ModuleGraphError, ConfigFileError) as error:
        print(error, file=sys.stderr)
        return 1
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
    )
    return 0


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
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    handler = args.handler
    result: int = handler(args)
    return result


if __name__ == "__main__":
    raise SystemExit(main())
