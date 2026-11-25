from __future__ import annotations

import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import numpy as np

from app.modules.ai.application.ports import VectorMatch, VectorUpsert

try:
    import hnswlib  # type: ignore[import-untyped]
except ImportError:  # pragma: no cover
    hnswlib = None


class LocalHnswVectorStore:
    """File-backed vectors under `var/ai/vectors` (hnswlib when present, else NumPy)."""

    def __init__(self, root: Path, *, dimensions: int = 768) -> None:
        self._root = root
        self._root.mkdir(parents=True, exist_ok=True)
        self._dimensions = dimensions
        self._loaded: dict[str, dict[str, tuple[np.ndarray, dict[str, Any]]]] = {}

    async def upsert(self, namespace: str, items: Sequence[VectorUpsert]) -> None:
        bucket = self._bucket(namespace)
        for item in items:
            bucket[item.id] = (self._normalize(item.vector), dict(item.metadata))
        self._persist(namespace, bucket)
        if hnswlib is not None:
            self._write_hnsw(namespace, bucket)

    async def search(
        self, namespace: str, vector: Sequence[float], *, limit: int = 10
    ) -> Sequence[VectorMatch]:
        bucket = self._bucket(namespace)
        if not bucket:
            return []
        query = self._normalize(vector)
        if hnswlib is not None and self._hnsw_path(namespace).is_file():
            matches = self._search_hnsw(namespace, query, limit=limit)
            if matches:
                return matches
        scored = sorted(
            ((item_id, float(np.dot(query, vec)), meta) for item_id, (vec, meta) in bucket.items()),
            key=lambda row: row[1],
            reverse=True,
        )
        return [
            VectorMatch(id=item_id, score=score, metadata=meta)
            for item_id, score, meta in scored[:limit]
        ]

    async def delete(self, namespace: str, ids: Sequence[str]) -> None:
        bucket = self._bucket(namespace)
        for item_id in ids:
            bucket.pop(item_id, None)
        self._persist(namespace, bucket)
        if hnswlib is not None:
            self._write_hnsw(namespace, bucket)

    def _bucket(self, namespace: str) -> dict[str, tuple[np.ndarray, dict[str, Any]]]:
        if namespace in self._loaded:
            return self._loaded[namespace]
        path = self._json_path(namespace)
        if path.is_file():
            raw = json.loads(path.read_text(encoding="utf-8"))
            self._loaded[namespace] = {
                item_id: (self._normalize(payload["vector"]), dict(payload.get("metadata", {})))
                for item_id, payload in raw.items()
            }
        else:
            self._loaded[namespace] = {}
        return self._loaded[namespace]

    def _normalize(self, vector: Sequence[float]) -> np.ndarray:
        arr = np.asarray(list(vector), dtype=np.float32)
        if arr.size != self._dimensions:
            sized = np.zeros(self._dimensions, dtype=np.float32)
            sized[: min(self._dimensions, arr.size)] = arr[: self._dimensions]
            arr = sized
        norm = float(np.linalg.norm(arr))
        return arr if norm == 0.0 else arr / norm

    def _json_path(self, namespace: str) -> Path:
        return self._root / f"{namespace}.json"

    def _hnsw_path(self, namespace: str) -> Path:
        return self._root / f"{namespace}.hnsw"

    def _label_path(self, namespace: str) -> Path:
        return self._root / f"{namespace}.labels.json"

    def _persist(
        self, namespace: str, bucket: dict[str, tuple[np.ndarray, dict[str, Any]]]
    ) -> None:
        serializable = {
            item_id: {"vector": vec.tolist(), "metadata": meta}
            for item_id, (vec, meta) in bucket.items()
        }
        self._json_path(namespace).write_text(json.dumps(serializable), encoding="utf-8")

    def _write_hnsw(
        self, namespace: str, bucket: dict[str, tuple[np.ndarray, dict[str, Any]]]
    ) -> None:
        if hnswlib is None:
            return
        count = max(len(bucket), 1)
        index = hnswlib.Index(space="cosine", dim=self._dimensions)
        index.init_index(max_elements=max(count, 16), ef_construction=200, M=16)
        labels: list[int] = []
        vectors: list[np.ndarray] = []
        label_map: dict[str, str] = {}
        for offset, item_id in enumerate(sorted(bucket), start=1):
            vec, _ = bucket[item_id]
            labels.append(offset)
            vectors.append(vec)
            label_map[str(offset)] = item_id
        if vectors:
            index.add_items(np.vstack(vectors), labels)
        index.save_index(str(self._hnsw_path(namespace)))
        self._label_path(namespace).write_text(json.dumps(label_map), encoding="utf-8")

    def _search_hnsw(self, namespace: str, query: np.ndarray, *, limit: int) -> list[VectorMatch]:
        if hnswlib is None:
            return []
        index = hnswlib.Index(space="cosine", dim=self._dimensions)
        index.load_index(str(self._hnsw_path(namespace)))
        index.set_ef(64)
        if index.get_current_count() == 0:
            return []
        knn_k = min(limit, index.get_current_count())
        labels, distances = index.knn_query(query.reshape(1, -1), k=knn_k)
        label_map = json.loads(self._label_path(namespace).read_text(encoding="utf-8"))
        bucket = self._bucket(namespace)
        out: list[VectorMatch] = []
        for label, distance in zip(labels[0], distances[0], strict=False):
            item_id = label_map.get(str(int(label)))
            if item_id is None:
                continue
            _, meta = bucket.get(item_id, (query, {}))
            out.append(VectorMatch(id=item_id, score=float(1.0 - distance), metadata=meta))
        return out
