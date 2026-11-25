from __future__ import annotations

from collections.abc import Mapping
from string import Formatter


class PromptRenderer:
    """Minimal `{name}` substitution for task templates."""

    _fmt = Formatter()

    def render(self, template: str, variables: Mapping[str, object]) -> str:
        try:
            return self._fmt.format(template, **variables)
        except KeyError as error:
            missing = str(error).strip("'")
            raise ValueError(f"missing prompt variable: {missing}") from error
