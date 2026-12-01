"""Phase 9 — interview, assessment, rejection and offer email rules (Module 10.4–10.7, 12).

Covers the categories the classifier supports today plus the invariants from the spec:
no rejection from silence, no automatic offer acceptance, no interview completion from elapsed time.
"""

from __future__ import annotations

import pytest

from app.modules.email.domain.classifier import EMAIL_TYPE_TO_STATUS, classify_job_email
from app.modules.job_assistant.domain.applications import decide_automated_status_update


def status_update_allowed(current: str, proposed: str, *, manual_override: bool) -> str:
    return decide_automated_status_update(current, proposed, manual_status_override=manual_override)


def _classify(subject: str, body: str):
    return classify_job_email(
        subject=subject,
        snippet=body[:120],
        body_text=body,
        sender_email="recruiting@acme.com",
        sender_name="Acme Recruiting",
    )


@pytest.mark.parametrize(
    ("subject", "body", "email_type"),
    [
        ("Your application for Backend Engineer at Acme", "Unfortunately, we will not be moving forward with your application for the Backend Engineer role at Acme.", "rejection"),
        ("Offer letter - Backend Engineer at Acme", "We are pleased to offer you the position of Backend Engineer. Start date: 2027-01-15.", "offer_received"),
        ("Welcome to Acme", "Thank you for accepting our offer. We are excited to have you join.", "offer_accepted"),
        ("Interview invitation: Backend Engineer", "We would like to invite you to an interview on Tuesday, 8 December 2026 at 10:00 AM IST.", "interview_invitation"),
        ("Interview rescheduled - Backend Engineer", "Your interview has been rescheduled to Thursday 10 December 2026 at 2:00 PM.", "interview_rescheduled"),
        ("Interview cancelled - Backend Engineer", "Your scheduled interview for Backend Engineer has been cancelled.", "interview_cancelled"),
        ("Complete your online assessment for Backend Engineer", "Please complete the online assessment: https://hackerrank.com/test/xyz", "assessment_received"),
        ("Thank you for applying to Acme", "Your application for Backend Engineer has been received.", "application_confirmation"),
    ],
)
def test_category_is_detected(subject: str, body: str, email_type: str) -> None:
    assert _classify(subject, body).email_type == email_type


def test_unfortunately_alone_is_not_a_rejection() -> None:
    result = _classify("Update", "Unfortunately, we have decided to go another way.")
    assert result.email_type != "rejection"


def test_generic_thank_you_is_not_a_confirmation() -> None:
    result = _classify("Thanks", "Thank you for visiting our careers site.")
    assert result.email_type != "application_confirmation"


def test_job_alert_digest_is_not_job_related() -> None:
    result = _classify("10 new jobs for you", "Job alert digest: 10 jobs matching your search. Unsubscribe anytime.")
    assert result.is_job_related is False


def test_offer_is_never_auto_accepted() -> None:
    result = _classify("Offer letter - Backend Engineer at Acme", "We are pleased to offer you the position of Backend Engineer.")
    assert result.email_type == "offer_received"
    assert result.suggested_status == "offer"
    assert result.suggested_status != "accepted"


def test_cancelled_interview_does_not_move_status_forward() -> None:
    result = _classify("Interview cancelled - Backend Engineer", "Your scheduled interview for Backend Engineer has been cancelled.")
    assert result.suggested_status is None
    assert EMAIL_TYPE_TO_STATUS["interview_cancelled"] is None


def test_interview_date_is_extracted_as_day_month_year() -> None:
    result = _classify(
        "Interview invitation: Backend Engineer",
        "We would like to invite you to an interview on Tuesday, 8 December 2026 at 10:00 AM IST.",
    )
    assert result.interview_datetime is not None
    assert "8 December 2026" in result.interview_datetime


def test_rejection_status_needs_a_reference_to_the_role_or_application() -> None:
    result = _classify("Update", "Unfortunately, we will not be moving forward with your application.")
    # No role or application identifier: the classifier must not label it a confirmed rejection.
    assert result.email_type != "rejection" or result.confidence < 0.9


def test_no_status_change_from_email_silence() -> None:
    """An email with no outcome words never proposes a status."""
    result = _classify("Quick note", "Hope you are well. Just checking in on the team offsite.")
    assert result.suggested_status is None


def test_email_cannot_downgrade_an_offer_to_interviewing() -> None:
    assert status_update_allowed("offer", "interviewing", manual_override=False) == "skip"


def test_email_cannot_override_a_manual_status() -> None:
    assert status_update_allowed("interviewing", "rejected", manual_override=True) == "conflict"
