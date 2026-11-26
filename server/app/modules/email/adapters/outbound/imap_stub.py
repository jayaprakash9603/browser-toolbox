from __future__ import annotations

from app.core.clock import utcnow
from app.modules.email.application.ports import SyncBatch, SyncMessage


class ImapStubProvider:
    provider_id = "imap"

    async def sync(
        self,
        *,
        address: str,
        access_token: str,
        since_uid: str | None,
        since_history_id: str | None = None,
        lookback_days: int = 14,
        limit: int = 25,
    ) -> SyncBatch:
        del address, access_token, since_history_id, lookback_days, limit
        base = int(since_uid or "1000")
        next_uid = str(base + 1)
        return SyncBatch(
            messages=(
                SyncMessage(
                    uid=next_uid,
                    external_message_id=f"imap-stub-{next_uid}",
                    sender_name="Hiring Team (Stub)",
                    sender_email="noreply@example-jobs.test",
                    subject="Application received (stub)",
                    snippet="Thank you for applying. This is a stub IMAP message.",
                    body_text="Thank you for applying. This is a stub IMAP message.",
                    received_at=utcnow(),
                ),
            ),
            next_uid=next_uid,
            status_label="stub",
        )
