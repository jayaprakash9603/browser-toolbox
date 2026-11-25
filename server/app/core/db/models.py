from __future__ import annotations

import app.core.db.tables  # noqa: F401  (core tables register on Base.metadata)
from app.core.plugins.loader import discover_modules
from app.core.plugins.module import hook


def import_all_models() -> None:
    """Every installed module's tables, enabled or not, so the schema is the same everywhere and
    enabling a module at runtime never needs a migration."""
    for plugin in discover_modules():
        register_models = hook(plugin, "register_models")
        if register_models is not None:
            register_models()
