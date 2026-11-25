from __future__ import annotations

from datetime import UTC, datetime

from app.modules.discovery.application.ports import SourceListing


class LeverFeedSource:
    source_id = "lever_feed"

    async def fetch(self, *, query: str, limit: int = 20) -> tuple[SourceListing, ...]:
        del limit
        company = query.strip() or "startup"
        now = datetime.now(tz=UTC)
        return (
            SourceListing(
                source=self.source_id,
                external_id=f"lever-{company}-7",
                title=f"{company.title()} Backend Developer (stub feed)",
                company=company.title(),
                location="Remote",
                url=f"https://jobs.lever.co/{company}/stub",
                posted_at=now,
            ),
        )
