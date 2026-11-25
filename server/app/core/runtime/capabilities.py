"""The capability manifest: which modules and features this server offers to this caller.

Absence means disabled. The manifest is short-lived (`expires_at`) and versioned
(`config_version`), and the extension swaps it atomically and fails closed when it expires."""

from __future__ import annotations

import hashlib
import json
from datetime import timedelta
from typing import Any

from app import __version__
from app.core.clock import utcnow
from app.core.plugins.module import CapabilityContext, ModuleCapabilities, hook
from app.core.plugins.runtime import ModuleRuntime
from app.core.runtime.config import RuntimeControl
from app.core.runtime.features import FlagOverrides
from app.core.security.principal import Principal

SCHEMA_VERSION = 1


async def evaluate_features(
    modules: ModuleRuntime, module_id: str, overrides: dict[str, bool] | Any
) -> dict[str, bool]:
    plugin = modules.get(module_id)
    if plugin is None or not modules.is_active(module_id):
        return {}
    key = plugin.info.key
    current = modules.current_settings(module_id)
    return {
        spec.name: bool(
            overrides.get(f"{key}.{spec.name}", current.features.get(spec.name, spec.default))
        )
        for spec in modules.features.get(module_id, ())
    }


async def build_manifest(
    *,
    modules: ModuleRuntime,
    runtime: RuntimeControl,
    flags: FlagOverrides | None,
    principal: Principal | None,
    ttl_s: int,
) -> dict[str, Any]:
    overrides = (
        dict(await flags.overrides_for(principal.user_id if principal else None)) if flags else {}
    )
    entries: dict[str, Any] = {}
    for plugin in modules.active():
        info = plugin.info
        if overrides.get(info.key) is False:
            continue
        features = await evaluate_features(modules, info.id, overrides)
        build = hook(plugin, "capability_manifest")
        context = CapabilityContext(principal, features, modules.current_settings(info.id))
        built = build(context) if build is not None else None
        capabilities = (
            built
            if isinstance(built, ModuleCapabilities)
            else ModuleCapabilities(features=features)
        )
        if capabilities.admin_only and not (principal is not None and principal.is_admin):
            continue
        public = set(capabilities.public)
        public.update(
            spec.name
            for spec in modules.features.get(info.id, ())
            if spec.public and features.get(spec.name)
        )
        entry: dict[str, Any] = {
            "enabled": True,
            "version": info.version,
            "features": dict(capabilities.features),
            "capabilities": sorted(capabilities.capabilities),
            "public": sorted(public),
        }
        if capabilities.status:
            entry["status"] = dict(capabilities.status)
        entry.update(capabilities.extra)
        entries[info.key] = entry
    now = utcnow()
    return {
        "schema_version": SCHEMA_VERSION,
        "server_version": __version__,
        "config_version": runtime.version,
        "issued_at": now.isoformat().replace("+00:00", "Z"),
        "expires_at": (now + timedelta(seconds=ttl_s)).isoformat().replace("+00:00", "Z"),
        "modules": entries,
    }


def manifest_etag(manifest: dict[str, Any]) -> str:
    stable = {k: v for k, v in manifest.items() if k not in ("issued_at", "expires_at")}
    digest = hashlib.sha256(json.dumps(stable, sort_keys=True).encode()).hexdigest()[:20]
    return f'"{digest}"'
