from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

DEFAULT_WEIGHTS: dict[str, int] = {
    "recognizedPortal": 10,
    "jobTitle": 10,
    "companyName": 10,
    "jobDescription": 10,
    "applicationForm": 15,
    "candidateFieldsPopulated": 10,
    "resumeUploaded": 15,
    "applicationQuestionsCompleted": 5,
    "submissionButtonInteracted": 5,
    "confirmationMessage": 10,
}

PAGE_CLASSIFICATIONS = frozenset(
    {
        "JOB_LISTING",
        "JOB_DETAILS",
        "JOB_APPLICATION_FORM",
        "APPLICATION_REVIEW",
        "APPLICATION_SUCCESS",
        "APPLICATION_FAILURE",
        "JOB_SEARCH_RESULTS",
        "NOT_JOB_RELATED",
        "UNKNOWN",
    }
)

BROWSER_EVENT_TYPES = frozenset(
    {
        "JOB_VIEWED",
        "APPLICATION_STARTED",
        "FORM_IN_PROGRESS",
        "RESUME_UPLOADED",
        "FORM_COMPLETED",
        "SUBMISSION_ATTEMPTED",
        "APPLICATION_SUBMITTED",
        "CONFIRMATION_DETECTED",
        "SUBMISSION_FAILED",
        "USER_CONFIRMED_SAVE",
    }
)


@dataclass(frozen=True, slots=True)
class IngestionDecision:
    action: str  # "create_or_update_application" | "create_review_candidate" | "record_only"
    target_status: str | None
    reason: str


def decide_browser_event_action(
    *,
    event_type: str,
    state: str,
    submission_confidence: float,
    overall_confidence: float,
    has_title: bool,
    has_company: bool,
    is_manual_save: bool = False,
    job_identity_confidence: float = 0.0,
) -> IngestionDecision:
    """Strict submission gate: high form-fill scores alone never create an applied record."""
    if event_type == "USER_CONFIRMED_SAVE":
        return IngestionDecision("create_or_update_application", "applied", "user_confirmed")

    if event_type == "JOB_VIEWED" and is_manual_save:
        return IngestionDecision("create_or_update_application", "saved", "manual_save")

    if event_type == "CONFIRMATION_DETECTED" or state == "CONFIRMED":
        if submission_confidence >= 70 and (has_title or has_company):
            return IngestionDecision(
                "create_or_update_application", "confirmed", "strong_confirmation"
            )
        return IngestionDecision(
            "create_review_candidate", "applied", "confirmation_missing_job_identity"
        )

    if event_type == "APPLICATION_SUBMITTED" or state in (
        "APPLICATION_SUBMITTED",
        "CONFIRMATION_PENDING",
    ):
        if has_title and job_identity_confidence >= 70:
            return IngestionDecision(
                "create_or_update_application",
                "applied",
                "high_identity_final_apply",
            )
        if submission_confidence >= 65 and has_title and has_company:
            return IngestionDecision(
                "create_or_update_application", "applied", "submission_detected"
            )
        return IngestionDecision(
            "create_review_candidate", "applied", "weak_submission_needs_review"
        )

    if event_type == "SUBMISSION_ATTEMPTED":
        if submission_confidence >= 55:
            return IngestionDecision(
                "create_review_candidate", "applied", "submission_attempted_unconfirmed"
            )
        return IngestionDecision("record_only", None, "attempt_awaiting_confirmation")

    if event_type == "SUBMISSION_FAILED":
        return IngestionDecision("record_only", None, "submission_failed")

    # Viewing / filling / resume uploaded without submission must NOT mark as applied
    if overall_confidence >= 30:
        return IngestionDecision("record_only", None, "in_progress_observation")

    return IngestionDecision("record_only", None, "low_confidence")


def normalize_weights(raw: Mapping[str, object] | None) -> dict[str, int]:
    merged = dict(DEFAULT_WEIGHTS)
    if not raw:
        return merged
    for key in DEFAULT_WEIGHTS:
        val = raw.get(key)
        if isinstance(val, (int, float)) and 0 <= val <= 100:
            merged[key] = int(val)
    return merged
