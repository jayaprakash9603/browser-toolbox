from __future__ import annotations

import os

import pytest


@pytest.fixture(autouse=True)
def _isolated_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests never see the developer's BT_* variables or server/.env."""
    for key in list(os.environ):
        if key.upper().startswith("BT_"):
            monkeypatch.delenv(key)
