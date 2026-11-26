from __future__ import annotations

from collections.abc import Sequence

from app.modules.ai.api import VectorStorePort, VectorUpsert
from app.modules.rag.application.ports import ProductVectorItem, ProductVectorMatch


class AiVectorStoreAdapter:
    """Bridges `app.modules.ai.api.VectorStorePort` into RAG's framework-free port."""

    def __init__(self, store: VectorStorePort) -> None:
        self._store = store

    async def upsert(self, namespace: str, items: Sequence[ProductVectorItem]) -> None:
        if not items:
            return
        payload = [
            VectorUpsert(id=item.id, vector=item.vector, metadata=item.metadata) for item in items
        ]
        await self._store.upsert(namespace, payload)

    async def search(
        self, namespace: str, vector: Sequence[float], *, limit: int = 16
    ) -> Sequence[ProductVectorMatch]:
        matches = await self._store.search(namespace, vector, limit=limit)
        return [
            ProductVectorMatch(id=m.id, score=m.score, metadata=dict(m.metadata)) for m in matches
        ]

    async def delete(self, namespace: str, ids: Sequence[str]) -> None:
        if not ids:
            return
        await self._store.delete(namespace, ids)
