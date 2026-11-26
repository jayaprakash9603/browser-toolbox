from __future__ import annotations

import json
from collections.abc import AsyncIterator, Sequence

import httpx
import structlog

from app.modules.ai.application.ports import (
    EmbeddingRequest,
    EmbeddingResponse,
    LLMRequest,
    LLMResponse,
)
from app.modules.ai.domain.messages import ChatMessage

log = structlog.get_logger("app.ai.ollama")


def select_installed_model(requested: str, installed: Sequence[str]) -> str | None:
    if not installed:
        return None
    for name in installed:
        base = name.split(":", 1)[0]
        if name == requested or name.startswith(f"{requested}:") or base == requested:
            return name
    return installed[0]


class OllamaLLM:
    def __init__(self, *, base_url: str, default_model: str, timeout_s: float = 120.0) -> None:
        self._base_url = base_url.rstrip("/")
        self._default_model = default_model
        self._timeout = timeout_s

    async def complete(self, request: LLMRequest) -> LLMResponse:
        model = await self._model_for(request.model)
        payload = {
            "model": model,
            "messages": [_as_chat(message) for message in request.messages],
            "stream": False,
            "options": {"temperature": request.temperature, "num_predict": request.max_tokens},
        }
        if request.format_json:
            payload["format"] = "json"
        log.info("ollama.chat", mode="complete", model=model, url=f"{self._base_url}/api/chat")
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            response = await client.post(f"{self._base_url}/api/chat", json=payload)
            _raise_for_ollama(response)
            body = response.json()
        message = body.get("message") or {}
        content = str(message.get("content", ""))
        used = str(body.get("model", model))
        usage = body.get("prompt_eval_count", 0), body.get("eval_count", 0)
        return LLMResponse(
            content=content,
            model=used,
            prompt_tokens=int(usage[0] or 0),
            completion_tokens=int(usage[1] or 0),
        )

    async def stream(self, request: LLMRequest) -> AsyncIterator[str]:
        model = await self._model_for(request.model)
        payload = {
            "model": model,
            "messages": [_as_chat(message) for message in request.messages],
            "stream": True,
            "options": {"temperature": request.temperature, "num_predict": request.max_tokens},
        }
        log.info("ollama.chat", mode="stream", model=model, url=f"{self._base_url}/api/chat")
        async with (
            httpx.AsyncClient(timeout=self._timeout) as client,
            client.stream("POST", f"{self._base_url}/api/chat", json=payload) as response,
        ):
            if response.status_code >= 400:
                raw = (await response.aread()).decode("utf-8", "replace")
                raise RuntimeError(raw[:500] or f"Ollama HTTP {response.status_code}")
            async for line in response.aiter_lines():
                if not line:
                    continue
                try:
                    packet = json.loads(line)
                except json.JSONDecodeError:
                    continue
                error = packet.get("error")
                if error:
                    raise RuntimeError(str(error))
                part = packet.get("message") or {}
                delta = part.get("content")
                if delta:
                    yield str(delta)

    async def _model_for(self, requested: str | None) -> str:
        wanted = requested or self._default_model
        names = await self._list_models()
        if names is None:
            return wanted
        chosen = select_installed_model(wanted, names)
        if chosen is None:
            raise RuntimeError(f"Ollama has no models yet. Pull one with: ollama pull {wanted}")
        if chosen.split(":", 1)[0] != wanted.split(":", 1)[0] and chosen != wanted:
            log.warning("ollama.model_fallback", requested=wanted, using=chosen)
        return chosen

    async def _list_models(self) -> list[str] | None:
        try:
            async with httpx.AsyncClient(timeout=min(15.0, self._timeout)) as client:
                response = await client.get(f"{self._base_url}/api/tags")
                response.raise_for_status()
                models = response.json().get("models") or []
        except httpx.HTTPError:
            return None
        return [str(item.get("name")) for item in models if item.get("name")]


class OllamaEmbeddings:
    def __init__(self, *, base_url: str, default_model: str, timeout_s: float = 60.0) -> None:
        self._base_url = base_url.rstrip("/")
        self._default_model = default_model
        self._timeout = timeout_s

    async def embed(self, request: EmbeddingRequest) -> EmbeddingResponse:
        model = request.model or self._default_model
        if not request.texts:
            return EmbeddingResponse(vectors=(), model=model, dimensions=0)
        texts = list(request.texts)
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            batch_response = await client.post(
                f"{self._base_url}/api/embed",
                json={"model": model, "input": texts, "truncate": True},
            )
            if batch_response.status_code != 404:
                _raise_for_ollama(batch_response)
                body = batch_response.json()
                raw_embeddings = body.get("embeddings") or []
                vectors = [tuple(float(part) for part in vec) for vec in raw_embeddings]
                dimensions = len(vectors[0]) if vectors else 0
                return EmbeddingResponse(
                    vectors=tuple(vectors),
                    model=str(body.get("model") or model),
                    dimensions=dimensions,
                )

            # Fallback for legacy Ollama servers that only expose /api/embeddings
            legacy_vectors: list[tuple[float, ...]] = []
            for text in texts:
                response = await client.post(
                    f"{self._base_url}/api/embeddings",
                    json={"model": model, "prompt": text[:4000]},
                )
                _raise_for_ollama(response)
                body = response.json()
                legacy_vectors.append(tuple(float(part) for part in body.get("embedding", ())))
        dimensions = len(legacy_vectors[0]) if legacy_vectors else 0
        return EmbeddingResponse(vectors=tuple(legacy_vectors), model=model, dimensions=dimensions)


def _raise_for_ollama(response: httpx.Response) -> None:
    if response.status_code < 400:
        return
    detail = response.text.strip()[:500] or f"Ollama HTTP {response.status_code}"
    raise RuntimeError(detail)


def _as_chat(message: ChatMessage) -> dict[str, str]:
    return {"role": message.role, "content": message.content}
