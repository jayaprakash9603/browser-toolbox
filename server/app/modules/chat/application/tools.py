from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

ChatToolHandler = Callable[[str, dict[str, Any]], Awaitable[str]]


@dataclass(frozen=True, slots=True)
class ChatToolSpec:
    """Contributed through the `register_chat_tools` hook on other modules."""

    name: str
    description: str
    parameters_schema: dict[str, object] = field(default_factory=dict)
    handler: ChatToolHandler | None = None
    keywords: tuple[str, ...] = ()
