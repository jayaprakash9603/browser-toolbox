from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, Field

from app.core.container import inject
from app.core.http.access import PUBLIC, CurrentPrincipal
from app.core.http.problems import forbidden, not_found, unprocessable
from app.modules.ai.api import AI_EXECUTOR, AI_ROUTER, CAPABILITIES
from app.modules.ai.application.executor import AIExecutor
from app.modules.ai.application.router import ProviderRouter
from app.modules.ai.application.tasks import AITaskSpec
from app.modules.ai.domain.errors import (
    ConsentRequired,
    LimitExceeded,
    SchemaValidationFailed,
    UnknownTask,
)


class TaskOut(BaseModel):
    name: str
    description: str
    consent: str
    module: str
    tags: list[str]

    @classmethod
    def of(cls, module: str, task: AITaskSpec) -> TaskOut:
        return cls(
            name=task.name,
            description=task.description,
            consent=task.consent,
            module=module,
            tags=list(task.tags),
        )


class RunIn(BaseModel):
    task: str = Field(min_length=2, max_length=120)
    input: dict[str, Any] = Field(default_factory=dict)
    consent: bool = False


class RunOut(BaseModel):
    task: str
    module: str
    output: dict[str, Any]
    model: str
    provider: str
    cached: bool
    run_id: str


class HealthOut(BaseModel):
    status: str
    provider: str
    circuit_open: bool
    capabilities: list[str]


Executor = Annotated[AIExecutor, Depends(inject(AI_EXECUTOR))]
AiRouter = Annotated[ProviderRouter, Depends(inject(AI_ROUTER))]


def build_router() -> APIRouter:
    router = APIRouter(tags=["ai"])

    @router.get("/health", operation_id="aiHealth", openapi_extra=PUBLIC)
    async def health(ai_router: AiRouter) -> HealthOut:
        breaker = ai_router.breaker
        return HealthOut(
            status="degraded" if breaker.is_open else "ok",
            provider=ai_router.provider,
            circuit_open=breaker.is_open,
            capabilities=list(CAPABILITIES),
        )

    @router.get("/tasks", operation_id="aiListTasks")
    async def list_tasks(principal: CurrentPrincipal, executor: Executor) -> list[TaskOut]:
        _ = principal
        return [TaskOut.of(module, task) for module, task in executor.registry.list()]

    @router.post("/run", operation_id="aiRunTask")
    async def run_task(
        payload: RunIn,
        principal: CurrentPrincipal,
        executor: Executor,
        x_ai_consent: Annotated[str | None, Header(alias="X-AI-Consent")] = None,
    ) -> RunOut:
        consent = payload.consent or (x_ai_consent or "").lower() in {"1", "true", "yes"}
        try:
            result = await executor.run(
                payload.task,
                user_id=principal.user_id,
                variables=payload.input,
                consent=consent,
            )
        except UnknownTask as error:
            raise not_found(str(error)) from error
        except ConsentRequired as error:
            raise forbidden("ai.consent_required", str(error)) from error
        except LimitExceeded as error:
            raise forbidden("ai.limit_exceeded", str(error)) from error
        except SchemaValidationFailed as error:
            raise unprocessable("ai.schema_invalid", str(error)) from error
        return RunOut(
            task=result.task,
            module=result.module,
            output=dict(result.output),
            model=result.model,
            provider=result.provider,
            cached=result.cached,
            run_id=result.run_id,
        )

    return router
