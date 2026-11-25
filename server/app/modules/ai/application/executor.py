from __future__ import annotations

import hashlib
import json
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import Any

from app.modules.ai.application.ports import AiCachePort, AiRunStore, LLMRequest
from app.modules.ai.application.prompts import PromptRenderer
from app.modules.ai.application.registry import AITaskRegistry
from app.modules.ai.application.router import ProviderRouter
from app.modules.ai.application.schema import (
    build_repair_prompt,
    extract_json,
    validate_against_schema,
)
from app.modules.ai.application.tasks import AITaskSpec
from app.modules.ai.domain.errors import ConsentRequired, LimitExceeded, SchemaValidationFailed
from app.modules.ai.domain.messages import ChatMessage


@dataclass(frozen=True, slots=True)
class RunResult:
    task: str
    module: str
    output: Mapping[str, Any]
    model: str
    provider: str
    cached: bool
    run_id: str


class AIExecutor:
    def __init__(
        self,
        registry: AITaskRegistry,
        router: ProviderRouter,
        runs: AiRunStore,
        cache: AiCachePort | None,
        *,
        max_requests_per_user_per_day: Callable[[], int],
        max_tokens_per_request: Callable[[], int],
        cache_enabled: Callable[[], bool],
        cache_ttl_s: Callable[[], int],
    ) -> None:
        self.registry = registry
        self._router = router
        self._runs = runs
        self._cache = cache
        self._max_requests = max_requests_per_user_per_day
        self._max_tokens = max_tokens_per_request
        self._cache_enabled = cache_enabled
        self._cache_ttl_s = cache_ttl_s
        self._prompts = PromptRenderer()

    async def run(
        self,
        task_name: str,
        *,
        user_id: str | None,
        variables: Mapping[str, Any],
        consent: bool,
    ) -> RunResult:
        module_id, task = self.registry.get(task_name)
        if task.consent == "required" and not consent:
            raise ConsentRequired(task_name)
        if user_id is not None:
            count = await self._runs.count_user_runs_today(user_id)
            if count >= self._max_requests():
                raise LimitExceeded("daily AI request limit exceeded")

        cache_key = self._cache_key(task, variables)
        if self._cache is not None and self._cache_enabled():
            cached = await self._cache.get(cache_key)
            if cached is not None:
                run_id = await self._runs.record(
                    user_id=user_id,
                    task=task_name,
                    provider=self._router.provider,
                    model=str(cached.get("model", "cache")),
                    status="ok",
                    prompt_tokens=0,
                    completion_tokens=0,
                    cached=True,
                    meta={"module": module_id},
                )
                output = cached.get("output")
                if isinstance(output, Mapping):
                    return RunResult(
                        task=task_name,
                        module=module_id,
                        output=dict(output),
                        model=str(cached.get("model", "cache")),
                        provider=self._router.provider,
                        cached=True,
                        run_id=run_id,
                    )

        output, model, usage = await self._execute(task, variables)
        run_id = await self._runs.record(
            user_id=user_id,
            task=task_name,
            provider=self._router.provider,
            model=model,
            status="ok",
            prompt_tokens=usage[0],
            completion_tokens=usage[1],
            cached=False,
            meta={"module": module_id},
        )
        if self._cache is not None and self._cache_enabled():
            await self._cache.put(
                cache_key,
                {"output": output, "model": model},
                ttl_s=self._cache_ttl_s(),
            )
        return RunResult(
            task=task_name,
            module=module_id,
            output=output,
            model=model,
            provider=self._router.provider,
            cached=False,
            run_id=run_id,
        )

    async def _execute(
        self, task: AITaskSpec, variables: Mapping[str, Any]
    ) -> tuple[dict[str, Any], str, tuple[int, int]]:
        user_prompt = self._prompts.render(task.user_prompt_template, variables)
        messages = [
            ChatMessage("system", task.system_prompt),
            ChatMessage("user", user_prompt),
        ]
        request = LLMRequest(
            messages=messages,
            max_tokens=min(task.max_output_tokens, self._max_tokens()),
            temperature=task.temperature,
            model=task.model,
            format_json=task.output_schema is not None,
        )
        call = await self._router.complete(request)
        text = call.response.content
        data = await self._coerce_json(text, task, repair=lambda: self._repair(task, text))
        if not validate_against_schema(data, task.output_schema):
            repaired = await self._repair(task, text)
            data = await self._coerce_json(
                repaired,
                task,
                repair=lambda: self._repair(task, repaired, attempt=2),
            )
            if not validate_against_schema(data, task.output_schema):
                raise SchemaValidationFailed("output did not match task schema after repair")
        return (
            dict(data) if isinstance(data, Mapping) else {"value": data},
            call.response.model,
            (call.response.prompt_tokens, call.response.completion_tokens),
        )

    async def _coerce_json(
        self,
        text: str,
        task: AITaskSpec,
        *,
        repair: Callable[[], Awaitable[str]],
    ) -> Any:
        try:
            return extract_json(text)
        except ValueError:
            if task.output_schema is None:
                return {"text": text.strip()}
            text = await repair()
            return extract_json(text)

    async def _repair(self, task: AITaskSpec, previous: str, *, attempt: int = 1) -> str:
        prompt = build_repair_prompt(previous, task.output_schema)
        messages = [
            ChatMessage("system", "Return only valid JSON for the described schema."),
            ChatMessage("user", prompt),
        ]
        request = LLMRequest(
            messages=messages,
            max_tokens=min(task.max_output_tokens, self._max_tokens()),
            temperature=0.0,
            model=task.model,
            format_json=True,
        )
        call = await self._router.complete(request)
        return call.response.content

    def _cache_key(self, task: AITaskSpec, variables: Mapping[str, Any]) -> str:
        digest = hashlib.sha256(
            json.dumps(
                {"task": task.name, "vars": variables},
                sort_keys=True,
                default=str,
            ).encode()
        )
        return digest.hexdigest()
