from __future__ import annotations

import importlib
import pkgutil
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from importlib.metadata import entry_points
from typing import Any

from pydantic import ValidationError

from app.core.config import Settings, secrets_in
from app.core.config.sources import deep_merge
from app.core.plugins.module import ModuleInfo, ModulePlugin, ModuleSettings

ENTRY_POINT_GROUP = "browser_toolbox.modules"
IN_TREE_PACKAGE = "app.modules"


class ModuleGraphError(RuntimeError):
    """The configured module set cannot start. Lists every problem, not just the first."""

    def __init__(self, problems: Sequence[str]) -> None:
        self.problems = tuple(problems)
        lines = "\n".join(f"  - {problem}" for problem in self.problems)
        super().__init__(f"module configuration is invalid:\n{lines}")


@dataclass(frozen=True, slots=True)
class ModulePlan:
    """Enabled modules in start order, plus dormant ones that only contribute metadata."""

    enabled: tuple[ModulePlugin, ...]
    dormant: tuple[ModuleInfo, ...]
    settings: Mapping[str, ModuleSettings]

    def is_enabled(self, module_id: str) -> bool:
        return any(plugin.info.id == module_id for plugin in self.enabled)


def _as_plugin(candidate: object, origin: str) -> ModulePlugin:
    if not isinstance(candidate, ModulePlugin):
        raise ModuleGraphError([f"{origin} does not provide a ModulePlugin instance"])
    return candidate


def discover_modules(package: str = IN_TREE_PACKAGE) -> list[ModulePlugin]:
    """In-tree modules (`app/modules/<id>/plugin.py` exposing `MODULE`) and installed packages
    registered under the `browser_toolbox.modules` entry point group."""
    plugins: list[ModulePlugin] = []
    root = importlib.import_module(package)
    for info in sorted(pkgutil.iter_modules(root.__path__), key=lambda item: item.name):
        if not info.ispkg:
            continue
        name = f"{package}.{info.name}.plugin"
        try:
            plugin_module = importlib.import_module(name)
        except ModuleNotFoundError as error:
            if error.name == name:
                continue
            raise
        plugins.append(_as_plugin(getattr(plugin_module, "MODULE", None), name))
    for entry in entry_points(group=ENTRY_POINT_GROUP):
        plugins.append(_as_plugin(entry.load(), f"entry point {entry.name}"))
    return plugins


def topological_order(
    active: Mapping[str, ModulePlugin], problems: list[str]
) -> list[ModulePlugin]:
    edges: dict[str, set[str]] = {}
    for module_id, plugin in active.items():
        deps = set(plugin.info.requires) | {dep for dep in plugin.info.optional if dep in active}
        edges[module_id] = {dep for dep in deps if dep in active}

    ordered: list[ModulePlugin] = []
    remaining = dict(edges)
    while remaining:
        ready = sorted(module_id for module_id, deps in remaining.items() if not deps)
        if not ready:
            cycle = ", ".join(sorted(remaining))
            problems.append(f"dependency cycle between modules: {cycle}")
            return ordered
        for module_id in ready:
            ordered.append(active[module_id])
            del remaining[module_id]
        for deps in remaining.values():
            deps.difference_update(ready)
    return ordered


def module_settings_raw(
    settings: Settings, module_id: str, overrides: Mapping[str, Any] | None = None
) -> dict[str, Any]:
    raw = settings.module_section(module_id).model_dump()
    return deep_merge(raw, overrides or {})


def plan_modules(
    installed: Iterable[ModulePlugin],
    settings: Settings,
    overrides: Mapping[str, Mapping[str, Any]] | None = None,
) -> ModulePlan:
    """Validates the module graph and settings. `overrides` are runtime changes per module
    (`{"job_assistant": {"enabled": True, "features": {"kanban": False}}}`)."""
    overrides = overrides or {}
    problems: list[str] = []
    by_id: dict[str, ModulePlugin] = {}
    owners: dict[tuple[str, str], str] = {}
    for plugin in installed:
        info = plugin.info
        if info.id in by_id:
            problems.append(f"module id {info.id!r} is installed twice")
            continue
        by_id[info.id] = plugin
        claims: list[tuple[str, str | None]] = [
            ("manifest key", info.key),
            ("table prefix", info.table_prefix),
            *(("api prefix", prefix) for prefix in info.api_prefixes),
        ]
        for kind, value in claims:
            if value is None:
                continue
            owner = owners.setdefault((kind, value), info.id)
            if owner != info.id:
                problems.append(f"modules {owner} and {info.id} share {kind} {value!r}")

    for module_id, section in settings.modules.items():
        if section.enabled and module_id not in by_id:
            problems.append(f"module {module_id!r} is enabled in configuration but not installed")

    def wanted(module_id: str, plugin: ModulePlugin) -> bool:
        if plugin.info.core:
            return True
        override = overrides.get(module_id, {}).get("enabled")
        return (
            bool(override) if override is not None else settings.module_section(module_id).enabled
        )

    active = {module_id: plugin for module_id, plugin in by_id.items() if wanted(module_id, plugin)}

    module_settings: dict[str, ModuleSettings] = {}
    for module_id, plugin in by_id.items():
        leaked = secrets_in(
            plugin.settings_model, settings.file_data, prefix=f"modules.{module_id}."
        )
        if leaked:
            problems.append(
                f"secrets must come from the environment, not YAML: {', '.join(leaked)}"
            )
    for module_id, plugin in active.items():
        for dep in plugin.info.requires:
            if dep not in by_id:
                problems.append(f"module {module_id} requires {dep!r}, which is not installed")
            elif dep not in active:
                problems.append(
                    f"module {module_id} requires {dep!r}, which is disabled; "
                    f"enable {dep} or disable {module_id}"
                )
        raw = module_settings_raw(settings, module_id, overrides.get(module_id))
        raw["enabled"] = True
        try:
            module_settings[module_id] = plugin.settings_model.model_validate(raw)
        except ValidationError as error:
            for detail in error.errors():
                location = ".".join(str(part) for part in detail["loc"])
                problems.append(f"modules.{module_id}.{location}: {detail['msg']}")

    ordered = topological_order(active, problems)
    if problems:
        raise ModuleGraphError(problems)

    dormant = tuple(
        plugin.info for module_id, plugin in sorted(by_id.items()) if module_id not in active
    )
    return ModulePlan(enabled=tuple(ordered), dormant=dormant, settings=module_settings)
