from __future__ import annotations

import asyncio
from dataclasses import dataclass

from app.modules.ai.application.circuit import CircuitBreaker
from app.modules.ai.application.ports import LLMPort, LLMRequest, LLMResponse
from app.modules.ai.domain.errors import ProviderUnavailable


@dataclass(frozen=True, slots=True)
class RoutedCall:
    provider: str
    response: LLMResponse


class ProviderRouter:
    def __init__(
        self,
        *,
        provider: str,
        llm: LLMPort,
        failure_threshold: int,
        recovery_s: float,
        max_concurrency: int = 2,
    ) -> None:
        self._provider = provider
        self._llm = llm
        self._breaker = CircuitBreaker(failure_threshold, recovery_s)
        self._max_concurrency = max(1, int(max_concurrency))
        self._semaphore = asyncio.Semaphore(self._max_concurrency)

    @property
    def provider(self) -> str:
        return self._provider

    @property
    def breaker(self) -> CircuitBreaker:
        return self._breaker

    @property
    def max_concurrency(self) -> int:
        return self._max_concurrency

    async def complete(self, request: LLMRequest) -> RoutedCall:
        if not self._breaker.allow():
            raise ProviderUnavailable(self._provider, "circuit open")
        async with self._semaphore:
            if not self._breaker.allow():
                raise ProviderUnavailable(self._provider, "circuit open")
            try:
                response = await self._llm.complete(request)
            except Exception as error:
                self._breaker.record_failure()
                raise ProviderUnavailable(self._provider, str(error)) from error
        self._breaker.record_success()
        return RoutedCall(provider=self._provider, response=response)
