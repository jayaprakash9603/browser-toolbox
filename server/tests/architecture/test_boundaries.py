"""Layer and module boundaries, checked on the real source tree with `ast`."""

from __future__ import annotations

import ast
from collections.abc import Iterator
from pathlib import Path

import pytest

from app.core.plugins import discover_modules

APP = Path(__file__).resolve().parents[2] / "app"
MODULES = APP / "modules"

FRAMEWORKS = (
    "fastapi",
    "starlette",
    "sqlalchemy",
    "alembic",
    "httpx",
    "httpx2",
    "uvicorn",
    "pydantic_settings",
)


def imports_of(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            if node.level:
                pytest.fail(f"{path}: relative imports are not allowed")
            if node.module:
                names.add(node.module)
    return names


def python_files(root: Path) -> Iterator[Path]:
    yield from sorted(root.rglob("*.py"))


def starts(name: str, *prefixes: str) -> bool:
    return any(name == prefix or name.startswith(f"{prefix}.") for prefix in prefixes)


def module_packages() -> list[Path]:
    return sorted(path for path in MODULES.iterdir() if (path / "__init__.py").is_file())


def test_scanner_sees_the_tree() -> None:
    assert len(list(python_files(APP))) > 10
    assert "app.core.plugins" in imports_of(MODULES / "example" / "plugin.py")


def test_core_never_imports_modules() -> None:
    offending = [
        f"{path.relative_to(APP)} -> {name}"
        for path in python_files(APP / "core")
        for name in imports_of(path)
        if starts(name, "app.modules")
    ]
    assert offending == []


@pytest.mark.parametrize("package", module_packages(), ids=lambda path: path.name)
def test_domain_is_pure(package: Path) -> None:
    own = f"app.modules.{package.name}"
    offending = [
        f"{path.relative_to(APP)} -> {name}"
        for path in python_files(package / "domain")
        for name in imports_of(path)
        if starts(name, *FRAMEWORKS, "pydantic")
        or starts(name, f"{own}.application", f"{own}.adapters", f"{own}.plugin", f"{own}.api")
        or (starts(name, "app.modules") and not starts(name, own))
    ]
    assert offending == []


@pytest.mark.parametrize("package", module_packages(), ids=lambda path: path.name)
def test_application_never_reaches_adapters_or_frameworks(package: Path) -> None:
    own = f"app.modules.{package.name}"
    offending = [
        f"{path.relative_to(APP)} -> {name}"
        for path in python_files(package / "application")
        for name in imports_of(path)
        if starts(name, *FRAMEWORKS) or starts(name, f"{own}.adapters", f"{own}.plugin")
    ]
    assert offending == []


def test_modules_use_only_declared_public_apis() -> None:
    infos = {plugin.info.id: plugin.info for plugin in discover_modules()}
    offending: list[str] = []
    for package in module_packages():
        info = infos[package.name]
        allowed = set(info.requires) | set(info.optional)
        for path in python_files(package):
            for name in imports_of(path):
                parts = name.split(".")
                if parts[:2] != ["app", "modules"] or len(parts) < 3 or parts[2] == package.name:
                    continue
                if parts[2] not in allowed or parts[3:] not in ([], ["api"]):
                    offending.append(f"{path.relative_to(APP)} -> {name}")
    assert offending == []


def test_every_module_package_is_a_plugin_named_after_its_folder() -> None:
    discovered = {plugin.info.id for plugin in discover_modules()}
    assert {package.name for package in module_packages()} <= discovered
