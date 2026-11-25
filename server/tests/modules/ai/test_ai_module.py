from __future__ import annotations

import tempfile
from collections.abc import Mapping
from pathlib import Path
from typing import Any

import pytest

from app.modules.ai.adapters.outbound.fake import FakeLLM
from app.modules.ai.adapters.outbound.local_hnsw import LocalHnswVectorStore
from app.modules.ai.application.circuit import CircuitBreaker
from app.modules.ai.application.ports import LLMRequest, LLMResponse, VectorUpsert
from app.modules.ai.application.router import ProviderRouter
from app.modules.ai.domain.errors import ProviderUnavailable
from app.modules.ai.domain.messages import ChatMessage
from tests.support import client, signed_in

HEALTH = "/api/v1/ai/health"
RUN = "/api/v1/ai/run"


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        assert api.get(HEALTH).status_code == 404
        plan = api.app.state.module_plan  # type: ignore[attr-defined]
        assert "ai" in {info.id for info in plan.dormant}


def test_health_and_task_run_with_fake_provider() -> None:
    modules: Mapping[str, Mapping[str, Any]] = {
        "ai": {"enabled": True, "provider": "fake"},
        "example_classifier": {"enabled": True},
    }
    with client(modules) as api:
        headers = signed_in(api)
        health = api.get(HEALTH)
        assert health.status_code == 200
        assert health.json()["provider"] == "fake"

        denied = api.post(
            RUN,
            json={"task": "example_classifier.label", "input": {"text": "label: positive"}},
            headers=headers,
        )
        assert denied.status_code == 403
        assert denied.json()["code"] == "ai.consent_required"

        run = api.post(
            RUN,
            json={
                "task": "example_classifier.label",
                "input": {"text": "label: positive"},
                "consent": True,
            },
            headers=headers,
        )
        assert run.status_code == 200, run.text
        body = run.json()
        assert body["task"] == "example_classifier.label"
        assert body["output"]["label"] == "positive"
        assert body["cached"] is False

        cached = api.post(
            RUN,
            json={
                "task": "example_classifier.label",
                "input": {"text": "label: positive"},
                "consent": True,
            },
            headers={**headers, "X-AI-Consent": "true"},
        )
        assert cached.status_code == 200
        assert cached.json()["cached"] is False


def test_cache_records_second_hit_when_enabled() -> None:
    modules: Mapping[str, Mapping[str, Any]] = {
        "ai": {"enabled": True, "provider": "fake", "cache_enabled": True},
        "example_classifier": {"enabled": True},
    }
    with client(modules) as api:
        headers = signed_in(api)
        payload = {
            "task": "example_classifier.label",
            "input": {"text": "label: neutral"},
            "consent": True,
        }
        first = api.post(RUN, json=payload, headers=headers)
        second = api.post(RUN, json=payload, headers=headers)
        assert first.status_code == second.status_code == 200
        assert second.json()["cached"] is True


@pytest.mark.asyncio
async def test_local_hnsw_vector_store_numpy_fallback() -> None:
    with tempfile.TemporaryDirectory() as scratch:
        store = LocalHnswVectorStore(Path(scratch), dimensions=4)
        await store.upsert(
            "demo",
            [
                VectorUpsert("a", [1.0, 0.0, 0.0, 0.0], {"label": "a"}),
                VectorUpsert("b", [0.0, 1.0, 0.0, 0.0], {"label": "b"}),
            ],
        )
        matches = await store.search("demo", [0.9, 0.1, 0.0, 0.0], limit=1)
        assert matches[0].id == "a"
        assert matches[0].metadata["label"] == "a"


@pytest.mark.asyncio
async def test_circuit_breaker_blocks_provider() -> None:
    class BrokenLLM(FakeLLM):
        async def complete(self, request: LLMRequest) -> LLMResponse:
            raise RuntimeError("down")

    router = ProviderRouter(
        provider="fake",
        llm=BrokenLLM(),
        failure_threshold=1,
        recovery_s=60.0,
    )
    request = LLMRequest(messages=[ChatMessage("user", "hi")])
    with pytest.raises(ProviderUnavailable):
        await router.complete(request)
    assert router.breaker.is_open
    with pytest.raises(ProviderUnavailable, match="circuit open"):
        await router.complete(request)


def test_circuit_breaker_recovers_after_timeout(monkeypatch: pytest.MonkeyPatch) -> None:
    breaker = CircuitBreaker(failure_threshold=1, recovery_s=10.0)
    breaker.record_failure()
    assert breaker.is_open
    opened_at = breaker.opened_at
    assert opened_at is not None
    monkeypatch.setattr(
        "app.modules.ai.application.circuit.monotonic",
        lambda: opened_at + 11,
    )
    assert breaker.allow() is True
    assert breaker.is_open is False


def test_select_installed_model_prefers_requested_tag() -> None:
    from app.modules.ai.adapters.outbound.ollama import select_installed_model

    assert select_installed_model("llama3.2", []) is None
    assert select_installed_model("llama3.2", ["llama3.2:latest", "mistral"]) == "llama3.2:latest"
    assert select_installed_model("llama3.2", ["mistral:latest"]) == "mistral:latest"
