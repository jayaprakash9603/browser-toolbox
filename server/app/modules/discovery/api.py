"""Public contract of the discovery module."""

from __future__ import annotations

from typing import Any

from app.core.container import ServiceKey
from app.core.ports import RepoKey
from app.modules.discovery.application.ports import DiscoveryRepository

DISCOVERY_REPO = RepoKey[DiscoveryRepository]("discovery.repository")
DISCOVERY_SERVICE = ServiceKey[Any]("discovery.service")

CAPABILITIES: tuple[str, ...] = (
    "saved_searches",
    "listings",
    "watchlist",
    "sources",
)

__all__ = ["CAPABILITIES", "DISCOVERY_REPO", "DISCOVERY_SERVICE"]
