from __future__ import annotations

from app.core.plugins import Module, ModuleInfo, RegistrationContext


class EventsModule(Module):
    info = ModuleInfo(
        id="events",
        name="Live updates",
        version="1.0.0",
        description="Server-sent events: capability changes, job progress and notifications.",
        api_prefix="events",
        core=True,
    )

    def register(self, ctx: RegistrationContext) -> None:
        from app.modules.events.adapters.http import build_router

        ctx.add_router(build_router())


MODULE = EventsModule()
