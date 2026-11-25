from __future__ import annotations

from app.core.plugins import Module, ModuleInfo, RegistrationContext


class FlagsModule(Module):
    info = ModuleInfo(
        id="flags",
        name="Feature flags",
        version="1.0.0",
        description="Global and per-user feature overrides on top of deployment defaults.",
        core=True,
    )

    def register_models(self) -> None:
        import app.modules.flags.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.runtime.features import FLAG_OVERRIDES
        from app.core.services import DATABASE, MODULES, RUNTIME
        from app.modules.flags.adapters.outbound.service import FlagService
        from app.modules.flags.api import FLAG_ADMIN

        service = FlagService(
            ctx.container.resolve(DATABASE),
            ctx.container.resolve(MODULES),
            ctx.container.resolve(RUNTIME),
        )
        ctx.provide_value(FLAG_OVERRIDES, service)
        ctx.provide_value(FLAG_ADMIN, service)


MODULE = FlagsModule()
