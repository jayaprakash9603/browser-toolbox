from __future__ import annotations

from typing import Any

from app.core.ports import NotFound, UowFactory
from app.modules.discovery.api import DISCOVERY_REPO
from app.modules.discovery.application.ports import JobSourcePort, ListingRecord, SavedSearchRecord


class DiscoveryService:
    def __init__(self, uow: UowFactory, sources: dict[str, JobSourcePort]) -> None:
        self._uow = uow
        self._sources = sources

    def list_source_ids(self) -> tuple[str, ...]:
        return tuple(sorted(self._sources))

    async def list_saved_searches(self, user_id: str) -> list[SavedSearchRecord]:
        async with self._uow() as work:
            return await work.repo(DISCOVERY_REPO).list_saved_searches(user_id)

    async def create_saved_search(
        self, user_id: str, *, name: str, source: str, query: str
    ) -> SavedSearchRecord:
        if source not in self._sources:
            raise NotFound("source")
        async with self._uow() as work:
            saved = await work.repo(DISCOVERY_REPO).create_saved_search(
                user_id, name=name, source=source, query=query
            )
            await work.commit()
        return saved

    async def refresh_saved_search(self, user_id: str, saved_search_id: str) -> list[ListingRecord]:
        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            saved = await repo.get_saved_search(user_id, saved_search_id)
            if saved is None:
                raise NotFound("saved_search")
            source = self._sources.get(saved.source)
            if source is None:
                raise NotFound("source")
            fetched = await source.fetch(query=saved.query)
            listings = await repo.upsert_listings(user_id, fetched)
            await work.commit()
        return listings

    async def list_listings(self, user_id: str, *, limit: int = 50) -> list[ListingRecord]:
        async with self._uow() as work:
            return await work.repo(DISCOVERY_REPO).list_listings(user_id, limit=limit)

    async def list_watchlist(self, user_id: str) -> list[ListingRecord]:
        async with self._uow() as work:
            return await work.repo(DISCOVERY_REPO).list_watchlist(user_id)

    async def add_watchlist(self, user_id: str, listing_id: str) -> ListingRecord:
        async with self._uow() as work:
            listing = await work.repo(DISCOVERY_REPO).add_watchlist(user_id, listing_id)
            await work.commit()
        return listing

    async def status(self, user_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            counts = await work.repo(DISCOVERY_REPO).listing_counts(user_id)
        return {
            "sources": list(self.list_source_ids()),
            **counts,
        }
