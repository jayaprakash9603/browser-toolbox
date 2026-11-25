from __future__ import annotations

from app.modules.ai.application.tasks import AITaskSpec
from app.modules.ai.domain.errors import UnknownTask


class AITaskRegistry:
    def __init__(self) -> None:
        self._tasks: dict[str, tuple[str, AITaskSpec]] = {}

    def load(self, contributions: list[tuple[str, AITaskSpec]]) -> None:
        self._tasks = {spec.name: (module_id, spec) for module_id, spec in contributions}

    def get(self, name: str) -> tuple[str, AITaskSpec]:
        found = self._tasks.get(name)
        if found is None:
            raise UnknownTask(name)
        return found

    def list(self) -> list[tuple[str, AITaskSpec]]:
        return sorted(self._tasks.values(), key=lambda item: item[1].name)
