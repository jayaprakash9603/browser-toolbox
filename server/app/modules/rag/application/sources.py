from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True, slots=True)
class RagSourceSpec:
    """Contributed through the `register_rag_sources` hook on other modules."""

    id: str
    name: str
    description: str = ""
    tags: tuple[str, ...] = field(default_factory=tuple)
