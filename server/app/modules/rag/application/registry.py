from __future__ import annotations

from app.modules.rag.application.sources import RagSourceSpec


class RagSourceRegistry:
    def __init__(self) -> None:
        self._sources: dict[str, tuple[str, RagSourceSpec]] = {}

    def load(self, contributions: list[tuple[str, RagSourceSpec]]) -> None:
        self._sources = {spec.id: (module_id, spec) for module_id, spec in contributions}

    def get(self, source_id: str) -> tuple[str, RagSourceSpec] | None:
        return self._sources.get(source_id)

    def list(self) -> list[tuple[str, RagSourceSpec]]:
        return sorted(self._sources.values(), key=lambda item: item[1].id)
