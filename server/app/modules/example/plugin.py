from __future__ import annotations

from datetime import UTC, datetime

from pydantic import Field

from app.core.ids import new_id
from app.core.plugins import Module, ModuleInfo, ModuleSettings, RegistrationContext


class ExampleSettings(ModuleSettings):
    max_notes: int = Field(default=100, ge=1, le=10_000)


class ExampleModule(Module):
    info = ModuleInfo(
        id="example",
        name="Example notes",
        version="0.1.0",
        description="Reference module that shows the layering. Disabled unless configured.",
        api_prefix="example",
        table_prefix="ex_",
    )
    settings_model = ExampleSettings

    def register(self, ctx: RegistrationContext) -> None:
        from app.modules.example.adapters.http import build_router
        from app.modules.example.adapters.memory import InMemoryNoteRepository
        from app.modules.example.api import EXAMPLE_NOTES
        from app.modules.example.application.use_cases import NoteService

        settings = ctx.settings_as(ExampleSettings)
        repository = InMemoryNoteRepository()
        ctx.container.provide(
            EXAMPLE_NOTES,
            lambda _: NoteService(
                repository,
                new_id=new_id,
                clock=lambda: datetime.now(UTC),
                max_notes=settings.max_notes,
            ),
        )
        ctx.add_router(build_router())


MODULE = ExampleModule()
