from __future__ import annotations

from app.modules.chat.application.tools import ChatToolSpec


class ChatToolRegistry:
    def __init__(self) -> None:
        self._tools: dict[str, tuple[str, ChatToolSpec]] = {}

    def load(self, contributions: list[tuple[str, ChatToolSpec]]) -> None:
        self._tools = {spec.name: (module_id, spec) for module_id, spec in contributions}

    def list(self) -> list[tuple[str, ChatToolSpec]]:
        return sorted(self._tools.values(), key=lambda item: item[1].name)
