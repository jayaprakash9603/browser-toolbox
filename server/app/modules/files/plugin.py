from __future__ import annotations

from app.core.plugins import Module, ModuleInfo, RegistrationContext
from app.core.plugins.module import (
    CapabilityContext,
    Contributions,
    FeatureFlagSpec,
    ModuleCapabilities,
)
from app.modules.files.api import CAPABILITIES, FEATURE_KEYS, FILES_SERVICE
from app.modules.files.application.service import FilesService


class FilesModule(Module):
    info = ModuleInfo(
        id="files",
        name="Files",
        version="0.1.0",
        description="Upload metadata and presigned URL stubs.",
        requires=("users", "auth"),
        api_prefix="files",
        table_prefix="fi_",
    )

    def register_models(self) -> None:
        import app.modules.files.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import SETTINGS, UOW
        from app.modules.files.adapters.inbound.http import build_router
        from app.modules.files.adapters.outbound.repository import SqlFilesRepository
        from app.modules.files.application.ports import FILES_REPO

        settings = ctx.container.resolve(SETTINGS)
        ctx.repositories.register(FILES_REPO, lambda session: SqlFilesRepository(session))
        public_url = str(settings.app.public_url)
        ctx.provide(
            FILES_SERVICE,
            lambda c: FilesService(c.resolve(UOW), public_url),
        )
        ctx.add_router(build_router())

    def register_feature_flags(self, flags: Contributions[FeatureFlagSpec]) -> None:
        flags.add(FeatureFlagSpec("uploads", default=True, description="Presigned upload stubs"))

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        features = {key: bool(ctx.features.get(key, False)) for key in FEATURE_KEYS}
        return ModuleCapabilities(features=features, capabilities=CAPABILITIES)


MODULE = FilesModule()
