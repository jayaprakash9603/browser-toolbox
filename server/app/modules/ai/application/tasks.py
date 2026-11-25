from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any, Literal

ConsentMode = Literal["required", "none"]


@dataclass(frozen=True, slots=True)
class AITaskSpec:
    """Contributed through the `register_ai_tasks` hook on other modules."""

    name: str
    description: str = ""
    system_prompt: str = "You are a helpful assistant."
    user_prompt_template: str = "{input}"
    output_schema: Mapping[str, Any] | None = None
    consent: ConsentMode = "required"
    model: str | None = None
    max_output_tokens: int = 512
    temperature: float = 0.2
    tags: tuple[str, ...] = field(default_factory=tuple)
