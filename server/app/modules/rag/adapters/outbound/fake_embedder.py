from __future__ import annotations

import hashlib
import math
import struct


class FakeEmbedder:
    """Deterministic pseudo-embeddings for local development and tests."""

    def __init__(self, dimensions: int = 8) -> None:
        self._dimensions = dimensions

    async def embed(self, texts: list[str]) -> list[list[float]]:
        return [_vector_for(text, self._dimensions) for text in texts]


def _vector_for(text: str, dimensions: int) -> list[float]:
    digest = hashlib.sha256(text.encode("utf-8")).digest()
    values: list[float] = []
    cursor = 0
    while len(values) < dimensions:
        chunk = digest[cursor : cursor + 4]
        cursor = (cursor + 4) % len(digest)
        if len(chunk) < 4:
            chunk = (chunk + digest)[:4]
        (raw,) = struct.unpack("!I", chunk)
        values.append((raw % 10_000) / 10_000.0)
    norm = math.sqrt(sum(value * value for value in values)) or 1.0
    return [value / norm for value in values]
