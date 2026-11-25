from __future__ import annotations

import json
import re
from collections.abc import AsyncIterator, Sequence

from app.modules.ai.application.ports import (
    EmbeddingRequest,
    EmbeddingResponse,
    LLMRequest,
    LLMResponse,
)
from app.modules.ai.domain.messages import ChatMessage


def _last_user(messages: Sequence[ChatMessage]) -> str:
    for message in reversed(messages):
        if message.role == "user":
            return message.content
    return ""


class FakeLLM:
    def __init__(self, *, model: str = "fake-llm") -> None:
        self._model = model
        self.calls = 0

    async def complete(self, request: LLMRequest) -> LLMResponse:
        self.calls += 1
        text = _last_user(request.messages)
        if request.format_json or "Return corrected JSON" in text or "valid JSON" in text:
            content = self._json_reply(text)
        else:
            content = text.strip() or '{"echo": true}'
        return LLMResponse(
            content=content,
            model=request.model or self._model,
            prompt_tokens=max(1, len(text) // 4),
            completion_tokens=max(1, len(content) // 4),
        )

    def _json_reply(self, text: str) -> str:
        label_match = re.search(r'label\s*[:=]\s*"?([a-z]+)"?', text, flags=re.I)
        if label_match:
            return json.dumps({"label": label_match.group(1).lower(), "confidence": 0.9})
        previous = re.search(r"Previous output:\s*(\{[\s\S]*\})", text)
        if previous:
            try:
                data = json.loads(previous.group(1))
                if isinstance(data, dict) and "label" in data:
                    return json.dumps(data)
            except json.JSONDecodeError:
                pass
        return json.dumps({"label": "neutral", "confidence": 0.5})


class FakeEmbeddings:
    def __init__(self, *, model: str = "fake-embed", dimensions: int = 8) -> None:
        self._model = model
        self._dimensions = dimensions

    async def embed(self, request: EmbeddingRequest) -> EmbeddingResponse:
        vectors: list[tuple[float, ...]] = []
        for text in request.texts:
            seed = sum(ord(ch) for ch in text) % 997
            raw = [((seed * (index + 3)) % 101) / 100 for index in range(self._dimensions)]
            vectors.append(tuple(raw))
        return EmbeddingResponse(
            vectors=tuple(vectors),
            model=request.model or self._model,
            dimensions=self._dimensions,
        )


class FakeStream:
    def __init__(self, *, model: str = "fake-llm") -> None:
        self._llm = FakeLLM(model=model)

    async def stream(self, request: LLMRequest) -> AsyncIterator[str]:
        response = await self._llm.complete(request)
        chunk = 32
        text = response.content
        for offset in range(0, len(text), chunk):
            yield text[offset : offset + chunk]
