from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import not_found, unprocessable
from app.core.ports import NotFound
from app.modules.discovery.api import DISCOVERY_SERVICE
from app.modules.discovery.application.ports import ListingRecord
from app.modules.discovery.application.service import DiscoveryService
from app.modules.discovery.domain.listings import KNOWN_SOURCES

Discovery = Annotated[DiscoveryService, Depends(inject(DISCOVERY_SERVICE))]


class SavedSearchIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    source: str = Field(min_length=2, max_length=40)
    query: str = Field(min_length=1, max_length=240)


class SavedSearchOut(BaseModel):
    id: str
    name: str
    source: str
    query: str
    enabled: bool
    created_at: datetime


class ListingOut(BaseModel):
    id: str
    source: str
    external_id: str
    title: str
    company: str | None
    location: str | None
    url: str | None
    dedupe_hash: str
    watchlisted: bool
    posted_at: datetime | None
    created_at: datetime


class WatchlistIn(BaseModel):
    listing_id: str = Field(min_length=36, max_length=36)


def build_router() -> APIRouter:
    router = APIRouter(tags=["discovery"])

    @router.get("/sources", operation_id="discoveryListSources", openapi_extra=AUTHENTICATED)
    async def list_sources(discovery: Discovery) -> dict[str, list[str]]:
        return {"sources": list(discovery.list_source_ids())}

    @router.get(
        "/saved-searches", operation_id="discoveryListSavedSearches", openapi_extra=AUTHENTICATED
    )
    async def list_saved_searches(
        principal: CurrentPrincipal, discovery: Discovery
    ) -> list[SavedSearchOut]:
        rows = await discovery.list_saved_searches(principal.user_id)
        return [
            SavedSearchOut(
                id=row.id,
                name=row.name,
                source=row.source,
                query=row.query,
                enabled=row.enabled,
                created_at=row.created_at,
            )
            for row in rows
        ]

    @router.post(
        "/saved-searches",
        status_code=status.HTTP_201_CREATED,
        operation_id="discoveryCreateSavedSearch",
        openapi_extra=AUTHENTICATED,
    )
    async def create_saved_search(
        payload: SavedSearchIn, principal: CurrentPrincipal, discovery: Discovery
    ) -> SavedSearchOut:
        if payload.source not in KNOWN_SOURCES:
            raise unprocessable(
                "discovery.unknown_source",
                f"source must be one of: {', '.join(sorted(KNOWN_SOURCES))}",
            )
        try:
            saved = await discovery.create_saved_search(
                principal.user_id,
                name=payload.name,
                source=payload.source,
                query=payload.query,
            )
        except NotFound as error:
            raise not_found("Source") from error
        return SavedSearchOut(
            id=saved.id,
            name=saved.name,
            source=saved.source,
            query=saved.query,
            enabled=saved.enabled,
            created_at=saved.created_at,
        )

    @router.post(
        "/saved-searches/{saved_search_id}/refresh",
        operation_id="discoveryRefreshSavedSearch",
        openapi_extra=AUTHENTICATED,
    )
    async def refresh_saved_search(
        saved_search_id: str, principal: CurrentPrincipal, discovery: Discovery
    ) -> list[ListingOut]:
        try:
            listings = await discovery.refresh_saved_search(principal.user_id, saved_search_id)
        except NotFound as error:
            raise not_found("Saved search") from error
        return [_listing_out(row) for row in listings]

    @router.get("/listings", operation_id="discoveryListListings", openapi_extra=AUTHENTICATED)
    async def list_listings(principal: CurrentPrincipal, discovery: Discovery) -> list[ListingOut]:
        rows = await discovery.list_listings(principal.user_id)
        return [_listing_out(row) for row in rows]

    @router.get("/watchlist", operation_id="discoveryListWatchlist", openapi_extra=AUTHENTICATED)
    async def list_watchlist(principal: CurrentPrincipal, discovery: Discovery) -> list[ListingOut]:
        rows = await discovery.list_watchlist(principal.user_id)
        return [_listing_out(row) for row in rows]

    @router.post(
        "/watchlist",
        status_code=status.HTTP_201_CREATED,
        operation_id="discoveryAddWatchlist",
        openapi_extra=AUTHENTICATED,
    )
    async def add_watchlist(
        payload: WatchlistIn, principal: CurrentPrincipal, discovery: Discovery
    ) -> ListingOut:
        try:
            row = await discovery.add_watchlist(principal.user_id, payload.listing_id)
        except NotFound as error:
            raise not_found("Listing") from error
        return _listing_out(row)

    @router.get("/status", operation_id="discoveryStatus", openapi_extra=AUTHENTICATED)
    async def discovery_status(
        principal: CurrentPrincipal, discovery: Discovery
    ) -> dict[str, object]:
        return await discovery.status(principal.user_id)

    return router


def _listing_out(row: ListingRecord) -> ListingOut:
    return ListingOut(
        id=row.id,
        source=row.source,
        external_id=row.external_id,
        title=row.title,
        company=row.company,
        location=row.location,
        url=row.url,
        dedupe_hash=row.dedupe_hash,
        watchlisted=row.watchlisted,
        posted_at=row.posted_at,
        created_at=row.created_at,
    )
