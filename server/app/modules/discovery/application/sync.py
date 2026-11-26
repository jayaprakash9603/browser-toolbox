"""Live event-driven synchronization between Job Assistant applications and Discovery results."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

import structlog

from app.core.events.model import DomainEvent
from app.core.events.realtime import RealtimeBroker
from app.core.ports import UowFactory
from app.modules.discovery.api import DISCOVERY_REPO
from app.modules.discovery.domain.application_match import classify_application_status
from app.modules.job_assistant.api import ApplicationLookupPort

log = structlog.get_logger("app.discovery.sync")


class ApplicationSyncService:
    """Re-checks discovered jobs against live Job Assistant applications & pushes SSE updates."""

    def __init__(
        self,
        uow: UowFactory,
        *,
        app_lookup: ApplicationLookupPort | None = None,
        realtime: RealtimeBroker | None = None,
    ) -> None:
        self._uow = uow
        self._app_lookup = app_lookup
        self._realtime = realtime

    async def load_live_application_dicts(
        self, user_id: str, *, limit: int = 500
    ) -> tuple[list[dict[str, Any]], bool]:
        if self._app_lookup is None:
            return [], False
        try:
            snapshots = await self._app_lookup.list_live_applications(user_id, limit=limit)
        except Exception as err:
            log.warning("discovery_app_lookup_failed", user_id=user_id, error=str(err))
            return [], False

        rows: list[dict[str, Any]] = []
        for snap in snapshots:
            d = asdict(snap)
            rows.append(
                {
                    "application_id": d["id"],
                    "stage": d["status"],
                    "job_title": d["title"],
                    "company_name": d["company_name"],
                    "job_url": d["job_url"] or d["application_url"],
                    "requisition_id": d["requisition_id"],
                    "applied_at": (
                        d["applied_at"].isoformat() if d.get("applied_at") is not None else None
                    ),
                }
            )
        return rows, True

    async def sync_user_discovered_results(
        self,
        user_id: str,
        *,
        trigger: str = "application_event",
    ) -> dict[str, Any]:
        apps, available = await self.load_live_application_dicts(user_id)
        if not available:
            return {"updated": 0, "checked": 0, "lookup_available": False}

        updated_ids: list[str] = []
        checked = 0

        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            rows = await repo.list_recent_results_for_sync(user_id, limit=500)
            for row in rows:
                checked += 1
                classification = classify_application_status(
                    row["job"], apps, lookup_available=True
                )
                new_status = classification["application_status"]
                new_app_id = classification["matched_application_id"]
                new_reason = classification["application_match_reason"]
                if new_status != row.get("application_status") or new_app_id != row.get(
                    "matched_application_id"
                ):
                    await repo.update_search_result_by_id(
                        user_id,
                        row["result_id"],
                        {
                            "application_status": new_status,
                            "matched_application_id": new_app_id,
                            "application_match_reason": new_reason,
                        },
                    )
                    updated_ids.append(row["discovered_job_id"])

            if updated_ids:
                await repo.append_event(
                    user_id,
                    search_id=None,
                    event_type="application_synced",
                    message=(
                        f"Updated live application status on {len(updated_ids)} discovered job(s)."
                    ),
                    payload={"trigger": trigger, "updated_job_ids": updated_ids[:30]},
                )
            await work.commit()

        if self._realtime is not None and updated_ids:
            await self._realtime.publish(
                "discovery.application_synced",
                {
                    "trigger": trigger,
                    "updatedCount": len(updated_ids),
                    "updatedJobIds": updated_ids[:30],
                },
                user_id=user_id,
            )

        return {"updated": len(updated_ids), "checked": checked, "lookup_available": True}

    async def handle_application_event(self, event: DomainEvent) -> None:
        user_id = event.user_id or str(event.payload.get("user_id") or "")
        if not user_id:
            return
        await self.sync_user_discovered_results(user_id, trigger=event.name)
