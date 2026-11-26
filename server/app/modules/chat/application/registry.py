from __future__ import annotations

from typing import Any

from app.modules.chat.application.tools import ChatToolSpec


class ChatToolRegistry:
    def __init__(self) -> None:
        self._tools: dict[str, tuple[str, ChatToolSpec]] = {}

    def load(self, contributions: list[tuple[str, ChatToolSpec]]) -> None:
        self._tools = {spec.name: (module_id, spec) for module_id, spec in contributions}

    def list(self) -> list[tuple[str, ChatToolSpec]]:
        return sorted(self._tools.values(), key=lambda item: item[1].name)

    def get(self, name: str) -> ChatToolSpec | None:
        entry = self._tools.get(name)
        return entry[1] if entry is not None else None

    async def invoke(
        self, name: str, user_id: str, args: dict[str, Any] | None = None
    ) -> str | None:
        spec = self.get(name)
        if spec is None or spec.handler is None:
            return None
        return await spec.handler(user_id, dict(args or {}))
