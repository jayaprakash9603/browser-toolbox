from __future__ import annotations

from app.modules.email.application.ports import SyncBatch, SyncMessage


class ImapStubProvider:
    provider_id = "imap"

    async def sync(
        self,
        *,
        address: str,
        access_token: str,
        since_uid: str | None,
        limit: int = 25,
    ) -> SyncBatch:
        del address, access_token, limit
        base = int(since_uid or "1000")
        next_uid = str(base + 1)
        return SyncBatch(
            messages=(
                SyncMessage(
                    uid=next_uid,
                    subject="Application received (stub)",
                    snippet="Thank you for applying. This is a stub IMAP message.",
                ),
            ),
            next_uid=next_uid,
        )
