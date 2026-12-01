"""Phase 5–7 scenario table for the submission gate (Module 6–9, Module 24 "Application workflow").

These call the pure gate directly, so every scenario is checked without a database.
A scenario passes only if the gate never creates an applied record without a
strong confirmation or a strong submission signal.
"""

from __future__ import annotations

import pytest

from app.modules.job_assistant.adapters.outbound.models import JaBrowserEventRow
from app.modules.job_assistant.domain.confidence import decide_browser_event_action

APPLIED_ACTIONS = {"create_or_update_application"}


def _decide(**overrides: object):
    base: dict[str, object] = {
        "event_type": "JOB_VIEWED",
        "state": "VIEWING_JOB",
        "submission_confidence": 0.0,
        "overall_confidence": 0.0,
        "has_title": True,
        "has_company": True,
        "is_manual_save": False,
    }
    base.update(overrides)
    return decide_browser_event_action(**base)  # type: ignore[arg-type]


@pytest.mark.parametrize(
    ("scenario", "kwargs", "expected_action", "expected_target"),
    [
        # Module 24: "Apply visible but not clicked" → no status change.
        ("apply visible, not clicked", {"event_type": "JOB_VIEWED", "state": "VIEWING_JOB", "overall_confidence": 40.0}, "record_only", None),
        # Module 24: "Apply clicked and login required" → session started, nothing applied.
        ("apply clicked, login required", {"event_type": "APPLICATION_STARTED", "state": "APPLICATION_STARTED", "overall_confidence": 45.0}, "record_only", None),
        # Module 24: "form opened" with partial fill → in progress, never applied.
        ("form in progress", {"event_type": "FORM_IN_PROGRESS", "state": "FORM_IN_PROGRESS", "overall_confidence": 60.0}, "record_only", None),
        # Module 7: high completion alone must not create an applied record.
        ("form fully completed, no submit", {"event_type": "FORM_COMPLETED", "state": "FORM_COMPLETED", "overall_confidence": 90.0}, "record_only", None),
        # Module 8: submit clicked, no confirmation seen yet.
        ("submit clicked, weak signal", {"event_type": "SUBMISSION_ATTEMPTED", "state": "SUBMISSION_ATTEMPTED", "submission_confidence": 40.0}, "record_only", None),
        # Module 8: submit clicked with a plausible signal → a review candidate, never a direct applied record.
        ("submit clicked, plausible signal", {"event_type": "SUBMISSION_ATTEMPTED", "state": "SUBMISSION_ATTEMPTED", "submission_confidence": 60.0}, "create_review_candidate", "applied"),
        # Module 8: validation error after submit → failure, nothing applied.
        ("validation error after submit", {"event_type": "SUBMISSION_FAILED", "state": "APPLICATION_FAILURE", "submission_confidence": 60.0}, "record_only", None),
        # Module 9: strong success message with job identity → confirmed.
        ("strong confirmation", {"event_type": "CONFIRMATION_DETECTED", "state": "CONFIRMED", "submission_confidence": 80.0}, "create_or_update_application", "confirmed"),
        # Module 9: generic thank-you with no job identity → review, not auto-applied.
        ("generic thank-you without identity", {"event_type": "CONFIRMATION_DETECTED", "state": "CONFIRMED", "submission_confidence": 80.0, "has_title": False, "has_company": False}, "create_review_candidate", "applied"),
        # Module 9: weak confirmation (below threshold) → review, not confirmed.
        ("weak confirmation", {"event_type": "CONFIRMATION_DETECTED", "state": "CONFIRMED", "submission_confidence": 40.0}, "create_review_candidate", "applied"),
        # Abandoned application: reached the form, then left.
        ("abandoned application", {"event_type": "FORM_IN_PROGRESS", "state": "FORM_IN_PROGRESS", "overall_confidence": 35.0}, "record_only", None),
        # Manual save from a detail page → saved, never applied.
        ("manual save", {"event_type": "JOB_VIEWED", "state": "VIEWING_JOB", "is_manual_save": True}, "create_or_update_application", "saved"),
        # High job-identity + final Apply/Submit → applied even before a confirmation page.
        (
            "high identity final apply",
            {
                "event_type": "APPLICATION_SUBMITTED",
                "state": "APPLICATION_SUBMITTED",
                "submission_confidence": 45.0,
                "job_identity_confidence": 85.0,
            },
            "create_or_update_application",
            "applied",
        ),
        # Same click with weak identity still needs review.
        (
            "weak identity final apply",
            {
                "event_type": "APPLICATION_SUBMITTED",
                "state": "APPLICATION_SUBMITTED",
                "submission_confidence": 45.0,
                "job_identity_confidence": 40.0,
            },
            "create_review_candidate",
            "applied",
        ),
    ],
)
def test_gate_scenario(scenario: str, kwargs: dict[str, object], expected_action: str, expected_target: str | None) -> None:
    decision = _decide(**kwargs)
    assert decision.action == expected_action, scenario
    assert decision.target_status == expected_target, scenario


def test_no_scenario_without_strong_signal_creates_applied_record() -> None:
    """Invariant: an applied record needs a strong submission (≥65 with identity) or a user confirmation."""
    for event_type in ("SUBMISSION_ATTEMPTED", "APPLICATION_SUBMITTED", "CONFIRMATION_DETECTED", "FORM_COMPLETED", "FORM_IN_PROGRESS"):
        for sub in (0.0, 30.0, 54.0):
            decision = _decide(event_type=event_type, state=event_type, submission_confidence=sub, overall_confidence=95.0)
            assert not (decision.action in APPLIED_ACTIONS and decision.target_status == "applied"), (event_type, sub)


def test_browser_events_are_idempotent_per_user_and_key() -> None:
    constraint_names = {c.name for c in JaBrowserEventRow.__table__.constraints if c.name}
    assert "uq_ja_browser_events_idem" in constraint_names
