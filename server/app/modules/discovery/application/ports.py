from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol


@dataclass(frozen=True, slots=True)
class SourceListing:
    source: str
    external_id: str
    title: str
    company: str | None
    location: str | None
    url: str | None
    posted_at: datetime | None


@dataclass(frozen=True, slots=True)
class SavedSearchRecord:
    id: str
    name: str
    source: str
    query: str
    enabled: bool
    created_at: datetime


@dataclass(frozen=True, slots=True)
class ListingRecord:
    id: str
    source: str
    external_id: str
    title: str
    company: str | None
    location: str | None
    url: str | None
    dedupe_hash: str
    posted_at: datetime | None
    created_at: datetime
    watchlisted: bool


class JobSourcePort(Protocol):
    source_id: str

    async def fetch(self, *, query: str, limit: int = 20) -> tuple[SourceListing, ...]: ...


class DiscoveryRepository(Protocol):
    async def list_saved_searches(self, user_id: str) -> list[SavedSearchRecord]: ...

    async def create_saved_search(
        self, user_id: str, *, name: str, source: str, query: str
    ) -> SavedSearchRecord: ...

    async def get_saved_search(
        self, user_id: str, saved_search_id: str
    ) -> SavedSearchRecord | None: ...

    async def upsert_listings(
        self, user_id: str, listings: tuple[SourceListing, ...]
    ) -> list[ListingRecord]: ...

    async def list_listings(self, user_id: str, *, limit: int = 50) -> list[ListingRecord]: ...

    async def list_watchlist(self, user_id: str) -> list[ListingRecord]: ...

    async def add_watchlist(self, user_id: str, listing_id: str) -> ListingRecord: ...

    async def listing_counts(self, user_id: str) -> dict[str, Any]: ...
