from __future__ import annotations

from collections.abc import Mapping
from datetime import timedelta
from typing import Any

import structlog

from app.core.jobs import Schedule
from app.core.plugins import Module, ModuleInfo, RegistrationContext
from app.core.plugins.module import (
    CapabilityContext,
    Contributions,
    FeatureFlagSpec,
    ModuleCapabilities,
    TaskRegistrar,
)
from app.modules.ai.api import AITaskSpec
from app.modules.job_assistant.api import CAPABILITIES, FEATURE_KEYS

log = structlog.get_logger(__name__)

_FEATURE_DESCRIPTIONS: dict[str, str] = {
    "discovery": "Job discovery feed and saved searches",
    "applications": "Application tracking CRUD and pipeline",
    "kanban": "Kanban board surface",
    "email_sync": "Email-driven status detection",
    "application_detection": "Submission and page capture detection",
    "page_enrichment": "Enrich saved jobs from the open tab",
    "autofill_context": "Autofill hints from profile",
    "dashboard": "Insights dashboard",
    "ai_chat": "Job Assistant copilot chat",
    "ats_keywords": "ATS keyword suggestions",
    "context_menu": "Selection context menu for ATS keywords",
    "code_execution": "Server-side analytics code blocks",
}


class JobAssistantModule(Module):
    info = ModuleInfo(
        id="job_assistant",
        name="Job Assistant",
        version="0.1.0",
        description="Jobs, applications, profile, capture and reminders.",
        requires=("users", "auth", "audit"),
        optional=("ai",),
        api_prefix="ja",
        table_prefix="ja_",
    )

    def register_models(self) -> None:
        import app.modules.job_assistant.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import CURSORS, UOW
        from app.modules.job_assistant.adapters.inbound.ai_http import build_ai_router
        from app.modules.job_assistant.adapters.inbound.http import JA_SERVICE, build_router
        from app.modules.job_assistant.adapters.outbound.repository import SqlJobAssistantRepository
        from app.modules.job_assistant.api import JA_REPO
        from app.modules.job_assistant.application.service import JobAssistantService

        cursors = ctx.container.resolve(CURSORS)
        ctx.repositories.register(
            JA_REPO, lambda session: SqlJobAssistantRepository(session, cursors)
        )
        ctx.provide(JA_SERVICE, lambda c: JobAssistantService(c.resolve(UOW)))
        ctx.add_router(build_router())
        ctx.add_router(build_ai_router())

    def register_ai_tasks(self, tasks: Contributions[AITaskSpec]) -> None:
        tasks.add(
            AITaskSpec(
                name="job_assistant.extract_job",
                description="Extract structured job fields from user-provided page text.",
                system_prompt="Extract job title, company and requirements. JSON only.",
                user_prompt_template=(
                    "Job posting text:\n{text}\nReturn JSON with title, company, skills."
                ),
                output_schema={
                    "type": "object",
                    "properties": {
                        "title": {"type": "string"},
                        "company": {"type": "string"},
                        "skills": {"type": "array", "items": {"type": "string"}},
                    },
                },
                consent="required",
                tags=("job_assistant", "extraction"),
            )
        )
        tasks.add(
            AITaskSpec(
                name="job_assistant.resolve_fields",
                description="Suggest profile-backed values for application form fields.",
                system_prompt="Suggest values from the profile for each field. JSON only.",
                user_prompt_template="Fields: {fields}",
                output_schema={
                    "type": "object",
                    "required": ["fields"],
                    "properties": {"fields": {"type": "array"}},
                },
                consent="required",
                tags=("job_assistant", "forms"),
            )
        )

    def register_feature_flags(self, flags: Contributions[FeatureFlagSpec]) -> None:
        core_on = {"discovery", "applications", "kanban", "dashboard", "ai_chat"}
        for name in FEATURE_KEYS:
            flags.add(
                FeatureFlagSpec(
                    name,
                    default=name in core_on,
                    description=_FEATURE_DESCRIPTIONS.get(name, name),
                    public=name == "discovery",
                )
            )

    def register_tasks(self, tasks: TaskRegistrar) -> None:
        async def due_reminders(_payload: Mapping[str, Any]) -> None:
            log.info("job_assistant.reminders.due", status="stub")

        async def auto_ghost(_payload: Mapping[str, Any]) -> None:
            log.info("job_assistant.applications.auto_ghost", status="stub")

        async def dashboard_rollup(_payload: Mapping[str, Any]) -> None:
            log.info("job_assistant.dashboard.rollup", status="stub")

        tasks.add(
            "job_assistant.reminders.due",
            due_reminders,
            schedule=Schedule(every=timedelta(minutes=15)),
        )
        tasks.add(
            "job_assistant.applications.auto_ghost",
            auto_ghost,
            schedule=Schedule(cron="0 9 * * *"),
        )
        tasks.add(
            "job_assistant.dashboard.rollup",
            dashboard_rollup,
            schedule=Schedule(cron="0 2 * * *"),
        )

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        features = {key: bool(ctx.features.get(key, False)) for key in FEATURE_KEYS}
        return ModuleCapabilities(features=features, capabilities=CAPABILITIES)


MODULE = JobAssistantModule()
