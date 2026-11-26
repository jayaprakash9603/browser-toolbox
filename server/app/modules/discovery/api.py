"""Public contract of the discovery module."""

from __future__ import annotations

from typing import Any

from app.core.container import ServiceKey
from app.core.ports import RepoKey
from app.modules.discovery.application.ports import DiscoveryRepository

DISCOVERY_REPO = RepoKey[DiscoveryRepository]("discovery.repository")
DISCOVERY_SERVICE = ServiceKey[Any]("discovery.service")
DISCOVERY_ORCHESTRATOR = ServiceKey[Any]("discovery.orchestrator")
DISCOVERY_KEYWORDS = ServiceKey[Any]("discovery.keywords")
DISCOVERY_SYNC = ServiceKey[Any]("discovery.sync")

CAPABILITIES: tuple[str, ...] = (
    "saved_searches",
    "listings",
    "watchlist",
    "sources",
    "search_profiles",
    "keyword_expansion",
    "async_discovery",
    "company_watchlist",
    "browser_ingest",
    "live_application_sync",
)

__all__ = [
    "CAPABILITIES",
    "DISCOVERY_KEYWORDS",
    "DISCOVERY_ORCHESTRATOR",
    "DISCOVERY_REPO",
    "DISCOVERY_SERVICE",
    "DISCOVERY_SYNC",
]
