from __future__ import annotations

from collections.abc import AsyncIterator

import httpx

from app.modules.ai.application.ports import (
    EmbeddingRequest,
    EmbeddingResponse,
    LLMRequest,
    LLMResponse,
)
from app.modules.ai.domain.messages import ChatMessage


class OllamaLLM:
    def __init__(self, *, base_url: str, default_model: str, timeout_s: float = 120.0) -> None:
        self._base_url = base_url.rstrip("/")
        self._default_model = default_model
        self._timeout = timeout_s

    async def complete(self, request: LLMRequest) -> LLMResponse:
        payload = {
            "model": request.model or self._default_model,
            "messages": [_as_chat(message) for message in request.messages],
            "stream": False,
            "options": {"temperature": request.temperature, "num_predict": request.max_tokens},
        }
        if request.format_json:
            payload["format"] = "json"
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            response = await client.post(f"{self._base_url}/api/chat", json=payload)
            response.raise_for_status()
            body = response.json()
        message = body.get("message") or {}
        content = str(message.get("content", ""))
        model = str(body.get("model", request.model or self._default_model))
        usage = body.get("prompt_eval_count", 0), body.get("eval_count", 0)
        return LLMResponse(
            content=content,
            model=model,
            prompt_tokens=int(usage[0] or 0),
            completion_tokens=int(usage[1] or 0),
        )

    async def stream(self, request: LLMRequest) -> AsyncIterator[str]:
        payload = {
            "model": request.model or self._default_model,
            "messages": [_as_chat(message) for message in request.messages],
            "stream": True,
            "options": {"temperature": request.temperature, "num_predict": request.max_tokens},
        }
        async with (
            httpx.AsyncClient(timeout=self._timeout) as client,
            client.stream("POST", f"{self._base_url}/api/chat", json=payload) as response,
        ):
            response.raise_for_status()
            async for line in response.aiter_lines():
                if not line:
                    continue
                import json

                packet = json.loads(line)
                part = packet.get("message") or {}
                delta = part.get("content")
                if delta:
                    yield str(delta)


class OllamaEmbeddings:
    def __init__(self, *, base_url: str, default_model: str, timeout_s: float = 60.0) -> None:
        self._base_url = base_url.rstrip("/")
        self._default_model = default_model
        self._timeout = timeout_s

    async def embed(self, request: EmbeddingRequest) -> EmbeddingResponse:
        vectors: list[tuple[float, ...]] = []
        model = request.model or self._default_model
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            for text in request.texts:
                response = await client.post(
                    f"{self._base_url}/api/embeddings",
                    json={"model": model, "prompt": text},
                )
                response.raise_for_status()
                body = response.json()
                vector = tuple(float(part) for part in body.get("embedding", ()))
                vectors.append(vector)
        dimensions = len(vectors[0]) if vectors else 0
        return EmbeddingResponse(vectors=tuple(vectors), model=model, dimensions=dimensions)


def _as_chat(message: ChatMessage) -> dict[str, str]:
    return {"role": message.role, "content": message.content}
