"""Phase 8 — confirmation verification schedule and email matching scenarios (Module 10–11, 24)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.modules.email.domain.matcher import match_email_to_applications
from app.modules.email.domain.verification import (
    FIRST_CHECK_DELAY,
    MAX_ATTEMPTS,
    next_verification,
    search_window,
)
from app.modules.job_assistant.domain.applications import decide_automated_status_update


def status_update_allowed(current: str, proposed: str, *, manual_override: bool) -> str:
    # The status gate lives in the job-assistant domain (single source of truth).
    return decide_automated_status_update(current, proposed, manual_status_override=manual_override)

SUBMITTED = datetime(2026, 12, 1, 10, 0, tzinfo=UTC)


def _app(app_id: str, company: str, title: str, **extra: object) -> dict[str, object]:
    base: dict[str, object] = {
        "id": app_id,
        "company_name": company,
        "title": title,
        "job_url": f"https://boards.greenhouse.io/{company.lower()}/jobs/{app_id}",
        "applied_at": SUBMITTED,
        "status": "applied",
    }
    base.update(extra)
    return base


def _match(applications: list[dict[str, object]], **overrides: object):
    params: dict[str, object] = {
        "company_name": None,
        "company_domain": None,
        "job_title": None,
        "application_id": None,
        "requisition_id": None,
        "received_at": SUBMITTED + timedelta(minutes=5),
        "applications": applications,
    }
    params.update(overrides)
    return match_email_to_applications(**params)  # type: ignore[arg-type]


# ── scheduling (10.1–10.3) ────────────────────────────────────────────────


def test_first_check_runs_three_minutes_after_submission() -> None:
    schedule = next_verification(SUBMITTED, completed_attempts=0)
    assert schedule.attempt == 1
    assert schedule.run_at == SUBMITTED + FIRST_CHECK_DELAY
    assert timedelta(minutes=2) <= FIRST_CHECK_DELAY <= timedelta(minutes=5)


def test_retries_follow_growing_backoff_then_stop() -> None:
    runs = []
    for done in range(MAX_ATTEMPTS):
        runs.append(next_verification(SUBMITTED, completed_attempts=done).run_at)
    gaps = [b - a for a, b in zip(runs, runs[1:])]
    assert gaps == sorted(gaps)  # backoff never shrinks
    assert next_verification(SUBMITTED, completed_attempts=MAX_ATTEMPTS).run_at is None


def test_negative_attempt_count_is_rejected() -> None:
    with pytest.raises(ValueError):
        next_verification(SUBMITTED, completed_attempts=-1)


def test_search_window_covers_late_emails_but_not_long_before_submit() -> None:
    start, end = search_window(SUBMITTED)
    assert start < SUBMITTED < end
    assert end - SUBMITTED >= timedelta(days=7)
    assert SUBMITTED - start <= timedelta(hours=2)


# ── status gate: never downgrade a confirmed submission ───────────────────


def test_email_cannot_move_a_confirmed_submission_back_to_applied() -> None:
    assert status_update_allowed("confirmed", "applied", manual_override=False) == "skip"


def test_email_moves_applied_to_confirmed() -> None:
    assert status_update_allowed("applied", "confirmed", manual_override=False) == "apply"


def test_manual_status_is_never_overridden_by_email() -> None:
    assert status_update_allowed("applied", "interviewing", manual_override=True) == "conflict"


def test_rejection_is_allowed_after_application_and_never_from_saved() -> None:
    assert status_update_allowed("applied", "rejected", manual_override=False) == "apply"


# ── matching (Module 11, Module 24 "Email confirmation") ──────────────────


def test_confirmation_with_exact_application_id_matches() -> None:
    apps = [_app("a1", "Acme", "Backend Engineer", external_application_id="APP-7781")]
    decision = _match(apps, application_id="APP-7781")
    assert decision.match_state == "matched"
    assert decision.application_id == "a1"
    assert decision.tier == "exact_application_id"


def test_confirmation_matches_company_and_title() -> None:
    apps = [_app("a1", "Acme", "Backend Engineer")]
    decision = _match(apps, company_name="Acme", job_title="Backend Engineer")
    assert decision.match_state == "matched"
    assert decision.application_id == "a1"


def test_unrelated_company_is_unmatched() -> None:
    apps = [_app("a1", "Acme", "Backend Engineer")]
    decision = _match(apps, company_name="Globex", job_title="Sales Associate")
    assert decision.match_state == "unmatched"
    assert decision.application_id is None


def test_same_company_two_jobs_picks_the_one_whose_title_matches() -> None:
    apps = [
        _app("backend", "Acme", "Backend Engineer"),
        _app("data", "Acme", "Data Scientist"),
    ]
    decision = _match(apps, company_name="Acme", job_title="Backend Engineer")
    assert decision.match_state == "matched"
    assert decision.application_id == "backend"


def test_same_company_two_jobs_without_a_title_goes_to_review() -> None:
    apps = [
        _app("backend", "Acme", "Backend Engineer"),
        _app("data", "Acme", "Data Scientist"),
    ]
    decision = _match(apps, company_name="Acme", job_title=None)
    assert decision.match_state == "needs_review"


def test_duplicate_confirmation_maps_to_the_same_application() -> None:
    apps = [_app("a1", "Acme", "Backend Engineer")]
    first = _match(apps, company_name="Acme", job_title="Backend Engineer")
    second = _match(apps, company_name="Acme", job_title="Backend Engineer", received_at=SUBMITTED + timedelta(minutes=9))
    assert first.application_id == second.application_id == "a1"


def test_delayed_email_still_matches_by_company_and_title() -> None:
    apps = [_app("a1", "Acme", "Backend Engineer")]
    decision = _match(
        apps,
        company_name="Acme",
        job_title="Backend Engineer",
        received_at=SUBMITTED + timedelta(days=9),
    )
    assert decision.match_state == "matched"


def test_missing_email_date_does_not_block_a_match() -> None:
    apps = [_app("a1", "Acme", "Backend Engineer")]
    decision = _match(apps, company_name="Acme", job_title="Backend Engineer", received_at=None)
    assert decision.match_state == "matched"


def test_no_applications_means_unmatched() -> None:
    decision = _match([], company_name="Acme", job_title="Backend Engineer")
    assert decision.match_state == "unmatched"
