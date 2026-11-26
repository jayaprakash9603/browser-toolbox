"""Pure stdlib live application-history matcher classifying ALREADY_APPLIED vs NOT_APPLIED."""

from __future__ import annotations

from difflib import SequenceMatcher
from typing import Any

from app.modules.discovery.domain.normalization import (
    canonicalize_job_url,
    normalize_company_key,
    normalize_job_title,
)

_APPLIED_STAGES = frozenset({"applied", "screening", "interview", "offer", "accepted"})
_IN_PROGRESS_STAGES = frozenset({"saved", "draft", "in_progress", "applying"})
_REJECTED_STAGES = frozenset({"rejected", "withdrawn"})


def _status_for_stage(stage: str | None, *, uncertain: bool = False) -> str:
    if uncertain:
        return "POSSIBLY_APPLIED"
    st = (stage or "").strip().lower()
    if st in _REJECTED_STAGES:
        return "PREVIOUSLY_REJECTED"
    if st in _IN_PROGRESS_STAGES:
        return "APPLICATION_IN_PROGRESS"
    if st in _APPLIED_STAGES:
        return "ALREADY_APPLIED"
    return "ALREADY_APPLIED"


def classify_application_status(
    job: dict[str, Any],
    applications: list[dict[str, Any]],
    *,
    lookup_available: bool = True,
) -> dict[str, Any]:
    """Compare a normalized discovered job against live user application history."""
    if not lookup_available:
        return {
            "application_status": "APPLICATION_STATUS_UNKNOWN",
            "matched_application_id": None,
            "match_confidence": 0.0,
            "application_match_reason": "Application tracker lookup is unavailable.",
            "matched_stage": None,
            "matched_applied_at": None,
        }

    job_url = canonicalize_job_url(str(job.get("canonical_url") or job.get("job_url") or ""))
    job_company = normalize_company_key(str(job.get("company_name") or ""))
    job_title = str(job.get("normalized_title") or normalize_job_title(job.get("job_title")))
    job_req = str(job.get("requisition_id") or "").strip().lower()

    best_match: dict[str, Any] | None = None
    best_score = 0.0
    best_reason = ""
    best_uncertain = False

    for app in applications:
        app_id = str(app.get("application_id") or app.get("id") or "")
        if not app_id:
            continue
        stage = str(app.get("stage") or app.get("status") or "applied").lower()
        app_url = canonicalize_job_url(str(app.get("job_url") or ""))
        app_company = normalize_company_key(str(app.get("company_name") or ""))
        app_title = normalize_job_title(str(app.get("job_title") or app.get("title") or ""))
        app_req = str(app.get("requisition_id") or "").strip().lower()

        # 1. Exact canonical job URL
        if job_url and app_url and job_url == app_url:
            return {
                "application_status": _status_for_stage(stage),
                "matched_application_id": app_id,
                "match_confidence": 1.0,
                "application_match_reason": f"Exact job URL match (stage: {stage}).",
                "matched_stage": stage,
                "matched_applied_at": app.get("applied_at"),
            }

        # 2. Exact company + requisition ID
        if (
            job_company
            and app_company
            and job_company == app_company
            and job_req
            and job_req == app_req
        ):
            return {
                "application_status": _status_for_stage(stage),
                "matched_application_id": app_id,
                "match_confidence": 0.98,
                "application_match_reason": (
                    f"Matched company and requisition ID {job_req} (stage: {stage})."
                ),
                "matched_stage": stage,
                "matched_applied_at": app.get("applied_at"),
            }

        # 3. Company + title similarity
        if job_company and app_company:
            comp_sim = SequenceMatcher(None, job_company, app_company).ratio()
            if comp_sim < 0.85:
                continue
            title_sim = (
                SequenceMatcher(None, job_title, app_title).ratio()
                if job_title and app_title
                else 0.0
            )
            if title_sim >= 0.90:
                score = 0.94
                if score > best_score:
                    best_score = score
                    best_match = app
                    best_uncertain = False
                    best_reason = (
                        f"Matched {app.get('company_name')} — {app.get('job_title')} "
                        f"(stage: {stage})."
                    )
            elif title_sim >= 0.72:
                score = round(0.75 * title_sim + 0.25 * comp_sim, 3)
                if score > best_score:
                    best_score = score
                    best_match = app
                    best_uncertain = True
                    best_reason = (
                        f"Similar role previously tracked at {app.get('company_name')}: "
                        f"'{app.get('job_title')}' (stage: {stage})."
                    )

    if best_match is not None:
        stage = str(best_match.get("stage") or "applied").lower()
        return {
            "application_status": _status_for_stage(stage, uncertain=best_uncertain),
            "matched_application_id": str(best_match.get("application_id") or best_match.get("id")),
            "match_confidence": best_score,
            "application_match_reason": best_reason,
            "matched_stage": stage,
            "matched_applied_at": best_match.get("applied_at"),
        }

    return {
        "application_status": "NOT_APPLIED",
        "matched_application_id": None,
        "match_confidence": 0.0,
        "application_match_reason": None,
        "matched_stage": None,
        "matched_applied_at": None,
    }
