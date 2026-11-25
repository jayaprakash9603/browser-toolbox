"""OpenAI-compatible chat and embeddings. Only constructed when configured explicitly."""

from __future__ import annotations

from collections.abc import AsyncIterator

import httpx

from app.modules.ai.application.ports import (
    EmbeddingRequest,
    EmbeddingResponse,
    LLMRequest,
    LLMResponse,
)


class OpenAICompatibleLLM:
    def __init__(
        self,
        *,
        base_url: str,
        api_key: str,
        default_model: str,
        timeout_s: float = 120.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._api_key = api_key
        self._default_model = default_model
        self._timeout = timeout_s

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self._api_key}", "Content-Type": "application/json"}

    async def complete(self, request: LLMRequest) -> LLMResponse:
        payload = {
            "model": request.model or self._default_model,
            "messages": [{"role": msg.role, "content": msg.content} for msg in request.messages],
            "max_tokens": request.max_tokens,
            "temperature": request.temperature,
        }
        if request.format_json:
            payload["response_format"] = {"type": "json_object"}
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            response = await client.post(
                f"{self._base_url}/v1/chat/completions", headers=self._headers(), json=payload
            )
            response.raise_for_status()
            body = response.json()
        choice = (body.get("choices") or [{}])[0]
        content = str((choice.get("message") or {}).get("content", ""))
        usage = body.get("usage") or {}
        return LLMResponse(
            content=content,
            model=str(body.get("model", request.model or self._default_model)),
            prompt_tokens=int(usage.get("prompt_tokens", 0)),
            completion_tokens=int(usage.get("completion_tokens", 0)),
        )

    async def stream(self, request: LLMRequest) -> AsyncIterator[str]:
        payload = {
            "model": request.model or self._default_model,
            "messages": [{"role": msg.role, "content": msg.content} for msg in request.messages],
            "max_tokens": request.max_tokens,
            "temperature": request.temperature,
            "stream": True,
        }
        async with (
            httpx.AsyncClient(timeout=self._timeout) as client,
            client.stream(
                "POST",
                f"{self._base_url}/v1/chat/completions",
                headers=self._headers(),
                json=payload,
            ) as response,
        ):
            response.raise_for_status()
            async for line in response.aiter_lines():
                if not line or not line.startswith("data:"):
                    continue
                data = line.removeprefix("data:").strip()
                if data == "[DONE]":
                    break
                import json

                packet = json.loads(data)
                delta = (((packet.get("choices") or [{}])[0]).get("delta") or {}).get("content")
                if delta:
                    yield str(delta)


class OpenAICompatibleEmbeddings:
    def __init__(
        self,
        *,
        base_url: str,
        api_key: str,
        default_model: str,
        timeout_s: float = 60.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._api_key = api_key
        self._default_model = default_model
        self._timeout = timeout_s

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self._api_key}", "Content-Type": "application/json"}

    async def embed(self, request: EmbeddingRequest) -> EmbeddingResponse:
        payload = {"model": request.model or self._default_model, "input": list(request.texts)}
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            response = await client.post(
                f"{self._base_url}/v1/embeddings", headers=self._headers(), json=payload
            )
            response.raise_for_status()
            body = response.json()
        data = body.get("data") or []
        vectors = tuple(
            tuple(float(v) for v in item.get("embedding", ()))
            for item in sorted(data, key=lambda d: d.get("index", 0))
        )
        dimensions = len(vectors[0]) if vectors else 0
        return EmbeddingResponse(
            vectors=vectors,
            model=str(body.get("model", request.model or self._default_model)),
            dimensions=dimensions,
        )
