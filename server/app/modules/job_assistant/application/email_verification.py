"""Durable post-submission Gmail verification runner."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from app.core.clock import utcnow
from app.core.ports import UowFactory
from app.modules.job_assistant.api import JA_REPO
from app.modules.job_assistant.domain.detection import email_retry_delays_minutes, score_dimension
from app.modules.job_assistant.domain.gmail_verify import (
    gmail_permalink,
    html_to_text,
    targeted_gmail_query,
)


def _email_hits(
    *,
    company_match: bool,
    title_match: bool,
    account_match: bool,
    application_id: bool,
    requisition_id: bool,
    time_window: bool,
    wording: bool,
) -> list[dict[str, Any]]:
    hits: list[dict[str, Any]] = []
    if company_match:
        hits.append({"group": "company_match", "label": "Company match", "points": 20})
    if title_match:
        hits.append({"group": "job_title_match", "label": "Job title match", "points": 20})
    if account_match:
        hits.append({"group": "candidate_account", "label": "Candidate mailbox", "points": 15})
    if application_id:
        hits.append({"group": "application_id", "label": "Application ID", "points": 20})
    if requisition_id:
        hits.append({"group": "requisition_id", "label": "Requisition ID", "points": 10})
    if time_window:
        hits.append({"group": "time_window", "label": "Within time window", "points": 5})
    if wording:
        hits.append(
            {"group": "confirmation_wording", "label": "Confirmation wording", "points": 10}
        )
    return hits


class EmailVerificationRunner:
    def __init__(self, uow: UowFactory, email_service: Any | None = None) -> None:
        self._uow = uow
        self._email = email_service

    async def run_due(self, *, limit: int = 20) -> int:
        delays = email_retry_delays_minutes()
        processed = 0
        async with self._uow() as work:
            due = await work.repo(JA_REPO).list_due_email_verification_tasks(
                before=utcnow(), limit=limit
            )
        for task in due:
            processed += 1
            await self._run_one(task, delays)
        return processed

    async def _run_one(self, task: dict[str, Any], delays: tuple[int, ...]) -> None:
        user_id = str(task["user_id"])
        task_id = str(task["id"])
        application_id = str(task["application_id"])
        attempt = int(task.get("attempt") or 0)
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            app = await repo.get_application_detail(user_id, application_id)
            if app is None:
                await repo.update_email_verification_task(
                    user_id,
                    task_id,
                    {
                        "status": "failed",
                        "last_error": "application_missing",
                        "last_run_at": utcnow(),
                    },
                )
                await work.commit()
                return
            await repo.update_email_verification_task(
                user_id, task_id, {"status": "running", "last_run_at": utcnow()}
            )
            await work.commit()

        matched: dict[str, Any] | None = None
        if self._email is not None:
            try:
                messages = await self._email.list_job_updates(
                    user_id, application_id=application_id, limit=20
                )
            except Exception as error:
                messages = []
                last_error = str(error)[:400]
            else:
                last_error = None
            confirmation_types = {
                "application_confirmation",
                "application_received",
                "application_under_review",
            }
            title = str(app.get("title") or "").lower()
            company = str(app.get("company_name") or "").lower()
            for msg in messages:
                body = html_to_text(str(msg.get("snippet") or ""))
                haystack = f"{msg.get('subject') or ''} {body}".lower()
                scored = score_dimension(
                    "email_confirmation",
                    _email_hits(
                        company_match=bool(company and company in haystack),
                        title_match=bool(title and title in haystack),
                        account_match=True,
                        application_id=bool(
                            (app.get("external_application_id") or "")
                            and str(app.get("external_application_id")).lower() in haystack
                        ),
                        requisition_id=bool(
                            (app.get("requisition_id") or "")
                            and str(app.get("requisition_id")).lower() in haystack
                        ),
                        time_window=True,
                        wording=any(
                            phrase in haystack
                            for phrase in (
                                "received",
                                "thank you for applying",
                                "application submitted",
                            )
                        ),
                    ),
                    verified_terminal=str(msg.get("email_type") or "") in confirmation_types,
                )
                email_kind = str(msg.get("email_type") or "")
                if scored["confidence"] >= 70 or email_kind in confirmation_types:
                    matched = {**msg, "score": scored}
                    break
        else:
            last_error = None

        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            if matched is not None:
                permalink = gmail_permalink(
                    matched.get("thread_id"), matched.get("external_message_id")
                )
                await repo.update_application(
                    user_id,
                    application_id,
                    {
                        "status": "confirmed",
                        "email_confirmation_status": "confirmed",
                        "submission_status": "EMAIL_CONFIRMED",
                        "confirmation_received_at": utcnow(),
                        "gmail_permalink": permalink,
                        "matched_email_id": matched.get("id"),
                        "latest_email_summary": str(matched.get("subject") or "")[:300],
                        "latest_email_at": utcnow(),
                    },
                )
                await repo.update_email_verification_task(
                    user_id,
                    task_id,
                    {
                        "status": "matched",
                        "attempt": attempt + 1,
                        "matched_message_id": matched.get("id"),
                        "gmail_permalink": permalink,
                        "search_query": targeted_gmail_query(
                            company_name=app.get("company_name"),
                            job_title=app.get("title"),
                        ),
                        "result": {"score": matched.get("score")},
                        "last_error": None,
                        "last_run_at": utcnow(),
                    },
                )
            else:
                next_attempt = attempt + 1
                if next_attempt >= int(task.get("max_attempts") or len(delays)):
                    status = "dead_letter"
                    next_run = None
                else:
                    status = "pending"
                    minutes = delays[min(next_attempt, len(delays) - 1)]
                    next_run = utcnow() + timedelta(minutes=minutes)
                await repo.update_email_verification_task(
                    user_id,
                    task_id,
                    {
                        "status": status,
                        "attempt": next_attempt,
                        "next_run_at": next_run,
                        "last_error": last_error or "no_matching_email",
                        "last_run_at": utcnow(),
                        "search_query": targeted_gmail_query(
                            company_name=app.get("company_name"),
                            job_title=app.get("title"),
                        ),
                    },
                )
            await work.commit()
