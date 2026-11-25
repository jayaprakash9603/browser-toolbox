from __future__ import annotations

from collections.abc import Mapping
from typing import Protocol

from app.core.container import ServiceKey


class FlagOverrides(Protocol):
    """Stored flag overrides (provided by the flags module). Keys are `module` (module kill
    switch) or `module.feature`; user overrides win over global ones."""

    async def overrides_for(self, user_id: str | None) -> Mapping[str, bool]: ...


FLAG_OVERRIDES = ServiceKey[FlagOverrides]("core.flag_overrides")
