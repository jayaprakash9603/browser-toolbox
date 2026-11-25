from __future__ import annotations

from pydantic import Field

from app.core.clock import utcnow
from app.core.ids import new_id
from app.core.plugins import Module, ModuleInfo, ModuleSettings, RegistrationContext
from app.core.plugins.module import Contributions, FeatureFlagSpec


class ExampleSettings(ModuleSettings):
    max_notes: int = Field(default=100, ge=1, le=10_000, description="Notes per user")


class ExampleModule(Module):
    info = ModuleInfo(
        id="example",
        name="Example notes",
        version="0.2.0",
        description="Reference module that shows the layering. Disabled unless configured.",
        api_prefix="example",
        table_prefix="ex_",
    )
    settings_model = ExampleSettings

    def register(self, ctx: RegistrationContext) -> None:
        from app.modules.example.adapters.inbound.http import build_router
        from app.modules.example.adapters.outbound.memory import InMemoryNoteRepository
        from app.modules.example.api import EXAMPLE_NOTES
        from app.modules.example.application.use_cases import NoteService

        live = ctx.live_settings(ExampleSettings)
        repository = InMemoryNoteRepository()
        ctx.provide(
            EXAMPLE_NOTES,
            lambda _: NoteService(
                repository, new_id=new_id, clock=utcnow, max_notes=lambda: live().max_notes
            ),
        )
        ctx.add_router(build_router())

    def register_feature_flags(self, flags: Contributions[FeatureFlagSpec]) -> None:
        flags.add(FeatureFlagSpec("pinning", default=False, description="Pin notes to the top"))


MODULE = ExampleModule()
