from __future__ import annotations

from datetime import UTC, datetime

from app.modules.discovery.application.ports import SourceListing


class GreenhouseRssSource:
    source_id = "greenhouse_rss"

    async def fetch(self, *, query: str, limit: int = 20) -> tuple[SourceListing, ...]:
        del limit
        board = query.strip() or "acme"
        now = datetime.now(tz=UTC)
        return (
            SourceListing(
                source=self.source_id,
                external_id=f"gh-{board}-42",
                title=f"{board.title()} Platform Engineer (stub RSS)",
                company=board.title(),
                location="Hybrid",
                url=f"https://boards.greenhouse.io/{board}/jobs/42",
                posted_at=now,
            ),
        )
