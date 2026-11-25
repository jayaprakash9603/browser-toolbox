from __future__ import annotations

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import utcnow
from app.core.ports import NotFound
from app.modules.discovery.adapters.outbound.models import (
    DiscListingRow,
    DiscSavedSearchRow,
    DiscWatchlistRow,
)
from app.modules.discovery.application.ports import (
    ListingRecord,
    SavedSearchRecord,
    SourceListing,
)
from app.modules.discovery.domain.listings import listing_dedupe_hash


class SqlDiscoveryRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_saved_searches(self, user_id: str) -> list[SavedSearchRecord]:
        rows = await self._session.scalars(
            select(DiscSavedSearchRow)
            .where(
                DiscSavedSearchRow.user_id == user_id,
                DiscSavedSearchRow.deleted_at.is_(None),
            )
            .order_by(DiscSavedSearchRow.created_at.desc())
        )
        return [_saved_record(row) for row in rows]

    async def create_saved_search(
        self, user_id: str, *, name: str, source: str, query: str
    ) -> SavedSearchRecord:
        row = DiscSavedSearchRow(user_id=user_id, name=name, source=source, query=query)
        self._session.add(row)
        await self._session.flush()
        return _saved_record(row)

    async def get_saved_search(
        self, user_id: str, saved_search_id: str
    ) -> SavedSearchRecord | None:
        row = await self._session.scalar(
            select(DiscSavedSearchRow).where(
                DiscSavedSearchRow.user_id == user_id,
                DiscSavedSearchRow.id == saved_search_id,
                DiscSavedSearchRow.deleted_at.is_(None),
            )
        )
        return _saved_record(row) if row is not None else None

    async def upsert_listings(
        self, user_id: str, listings: tuple[SourceListing, ...]
    ) -> list[ListingRecord]:
        out: list[ListingRecord] = []
        for item in listings:
            dedupe = listing_dedupe_hash(
                source=item.source,
                external_id=item.external_id,
                title=item.title,
                company=item.company,
            )
            existing = await self._session.scalar(
                select(DiscListingRow).where(
                    DiscListingRow.user_id == user_id,
                    DiscListingRow.dedupe_hash == dedupe,
                    DiscListingRow.deleted_at.is_(None),
                )
            )
            if existing is None:
                existing = DiscListingRow(
                    user_id=user_id,
                    source=item.source,
                    external_id=item.external_id,
                    title=item.title,
                    company=item.company,
                    location=item.location,
                    url=item.url,
                    dedupe_hash=dedupe,
                    posted_at=item.posted_at,
                )
                self._session.add(existing)
                await self._session.flush()
            out.append(await _listing_record(self._session, existing))
        return out

    async def list_listings(self, user_id: str, *, limit: int = 50) -> list[ListingRecord]:
        rows = await self._session.scalars(
            select(DiscListingRow)
            .where(DiscListingRow.user_id == user_id, DiscListingRow.deleted_at.is_(None))
            .order_by(DiscListingRow.created_at.desc())
            .limit(limit)
        )
        return [await _listing_record(self._session, row) for row in rows]

    async def list_watchlist(self, user_id: str) -> list[ListingRecord]:
        rows = await self._session.scalars(
            select(DiscListingRow)
            .join(DiscWatchlistRow, DiscWatchlistRow.listing_id == DiscListingRow.id)
            .where(
                DiscWatchlistRow.user_id == user_id,
                DiscListingRow.deleted_at.is_(None),
            )
            .order_by(DiscWatchlistRow.created_at.desc())
        )
        return [await _listing_record(self._session, row, watchlisted=True) for row in rows]

    async def add_watchlist(self, user_id: str, listing_id: str) -> ListingRecord:
        listing = await self._session.scalar(
            select(DiscListingRow).where(
                DiscListingRow.user_id == user_id,
                DiscListingRow.id == listing_id,
                DiscListingRow.deleted_at.is_(None),
            )
        )
        if listing is None:
            raise NotFound("listing")
        exists = await self._session.scalar(
            select(DiscWatchlistRow.id).where(
                DiscWatchlistRow.user_id == user_id,
                DiscWatchlistRow.listing_id == listing_id,
            )
        )
        if exists is None:
            self._session.add(
                DiscWatchlistRow(user_id=user_id, listing_id=listing_id, created_at=utcnow())
            )
            await self._session.flush()
        return await _listing_record(self._session, listing, watchlisted=True)

    async def listing_counts(self, user_id: str) -> dict[str, Any]:
        listings = await self._session.scalar(
            select(func.count())
            .select_from(DiscListingRow)
            .where(DiscListingRow.user_id == user_id, DiscListingRow.deleted_at.is_(None))
        )
        watchlist = await self._session.scalar(
            select(func.count())
            .select_from(DiscWatchlistRow)
            .where(DiscWatchlistRow.user_id == user_id)
        )
        saved = await self._session.scalar(
            select(func.count())
            .select_from(DiscSavedSearchRow)
            .where(DiscSavedSearchRow.user_id == user_id, DiscSavedSearchRow.deleted_at.is_(None))
        )
        return {
            "listings": int(listings or 0),
            "watchlist": int(watchlist or 0),
            "saved_searches": int(saved or 0),
        }


def _saved_record(row: DiscSavedSearchRow) -> SavedSearchRecord:
    return SavedSearchRecord(
        id=row.id,
        name=row.name,
        source=row.source,
        query=row.query,
        enabled=row.enabled,
        created_at=row.created_at,
    )


async def _listing_record(
    session: AsyncSession, row: DiscListingRow, *, watchlisted: bool | None = None
) -> ListingRecord:
    if watchlisted is None:
        watchlisted = (
            await session.scalar(
                select(DiscWatchlistRow.id).where(
                    DiscWatchlistRow.user_id == row.user_id,
                    DiscWatchlistRow.listing_id == row.id,
                )
            )
        ) is not None
    return ListingRecord(
        id=row.id,
        source=row.source,
        external_id=row.external_id,
        title=row.title,
        company=row.company,
        location=row.location,
        url=row.url,
        dedupe_hash=row.dedupe_hash,
        posted_at=row.posted_at,
        created_at=row.created_at,
        watchlisted=watchlisted,
    )
