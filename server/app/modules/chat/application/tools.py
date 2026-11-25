from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True, slots=True)
class ChatToolSpec:
    """Contributed through the `register_chat_tools` hook on other modules."""

    name: str
    description: str
    parameters_schema: dict[str, object] = field(default_factory=dict)
