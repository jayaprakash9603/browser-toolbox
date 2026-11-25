from __future__ import annotations

from app.core.plugins import Module, ModuleInfo, RegistrationContext
from app.core.plugins.module import (
    CapabilityContext,
    Contributions,
    FeatureFlagSpec,
    ModuleCapabilities,
)
from app.modules.export.api import CAPABILITIES, EXPORT_SERVICE, FEATURE_KEYS
from app.modules.export.application.service import ExportService


class ExportModule(Module):
    info = ModuleInfo(
        id="export",
        name="Export",
        version="0.1.0",
        description="CSV exports and import preview stubs.",
        requires=("users", "auth"),
        optional=("job_assistant",),
        api_prefix="export",
    )

    def register(self, ctx: RegistrationContext) -> None:
        from app.modules.export.adapters.inbound.http import build_router

        ctx.provide_value(EXPORT_SERVICE, ExportService())
        ctx.add_router(build_router())

    def register_feature_flags(self, flags: Contributions[FeatureFlagSpec]) -> None:
        flags.add(FeatureFlagSpec("jobs_csv", default=True, description="Jobs CSV export"))

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        features = {key: bool(ctx.features.get(key, False)) for key in FEATURE_KEYS}
        return ModuleCapabilities(features=features, capabilities=CAPABILITIES)


MODULE = ExportModule()
