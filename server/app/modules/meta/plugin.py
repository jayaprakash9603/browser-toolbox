from __future__ import annotations

from app import __version__
from app.core.plugins import Module, ModuleInfo, RegistrationContext


class MetaModule(Module):
    info = ModuleInfo(
        id="meta",
        name="Platform metadata",
        version=__version__,
        description="Health and capability discovery for clients.",
        api_prefix="meta",
        core=True,
    )

    def register(self, ctx: RegistrationContext) -> None:
        from app.modules.meta.adapters.http import build_router

        ctx.add_router(build_router())


MODULE = MetaModule()
