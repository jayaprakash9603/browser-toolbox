from __future__ import annotations

from datetime import UTC, datetime

from app.modules.discovery.application.ports import SourceListing


class RemotiveSource:
    source_id = "remotive"

    async def fetch(self, *, query: str, limit: int = 20) -> tuple[SourceListing, ...]:
        del limit
        tag = query.strip() or "any"
        now = datetime.now(tz=UTC)
        return (
            SourceListing(
                source=self.source_id,
                external_id=f"remotive-{tag}-1",
                title=f"Remote {tag.title()} Engineer (stub)",
                company="Remotive Partner",
                location="Remote",
                url="https://remotive.com/remote-jobs/stub",
                posted_at=now,
            ),
        )
