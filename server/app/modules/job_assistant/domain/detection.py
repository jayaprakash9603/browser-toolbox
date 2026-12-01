"""Detection chain stages, explainable confidence, and two-tier submission."""

from __future__ import annotations

from typing import Any, Literal

DETECTION_CHAIN_STAGES = (
    "JOB_LISTING",
    "JOB_DETAILS",
    "APPLY_ACTION_DETECTED",
    "APPLICATION_STARTED",
    "APPLICATION_FORM",
    "APPLICATION_FORM_FILLING",
    "APPLICATION_REVIEW",
    "FINAL_SUBMISSION_ATTEMPTED",
    "SUBMISSION_CONFIRMATION",
    "EMAIL_VERIFICATION_PENDING",
    "EMAIL_CONFIRMATION_RECEIVED",
    "APPLICATION_TRACKED",
)

SUBMISSION_STATUSES = (
    "NOT_SUBMITTED",
    "SUBMISSION_ATTEMPTED",
    "SUBMISSION_PENDING",
    "SUBMISSION_FAILED",
    "SUBMISSION_CONFIRMED",
    "EMAIL_CONFIRMED",
)

DETAIL_STATUSES = (
    "APPLICATION_RECEIVED",
    "APPLICATION_UNDER_REVIEW",
    "ASSESSMENT_INVITATION",
    "ASSESSMENT_COMPLETED",
    "INTERVIEW_INVITATION",
    "INTERVIEW_SCHEDULED",
    "INTERVIEW_RESCHEDULED",
    "INTERVIEW_COMPLETED",
    "ADDITIONAL_INFORMATION_REQUESTED",
    "APPLICATION_ON_HOLD",
    "APPLICATION_WITHDRAWN",
    "REJECTED",
    "OFFER_RECEIVED",
    "OFFER_ACCEPTED",
    "OFFER_DECLINED",
    "POSITION_CLOSED",
    "JOB_CANCELLED",
)

KANBAN_FOR_DETAIL: dict[str, str] = {
    "APPLICATION_RECEIVED": "confirmed",
    "APPLICATION_UNDER_REVIEW": "confirmed",
    "ASSESSMENT_INVITATION": "assessment",
    "ASSESSMENT_COMPLETED": "assessment",
    "INTERVIEW_INVITATION": "interview_scheduled",
    "INTERVIEW_SCHEDULED": "interview_scheduled",
    "INTERVIEW_RESCHEDULED": "interview_scheduled",
    "INTERVIEW_COMPLETED": "interviewing",
    "ADDITIONAL_INFORMATION_REQUESTED": "confirmed",
    "APPLICATION_ON_HOLD": "confirmed",
    "APPLICATION_WITHDRAWN": "withdrawn",
    "REJECTED": "rejected",
    "OFFER_RECEIVED": "offer",
    "OFFER_ACCEPTED": "offer",
    "OFFER_DECLINED": "withdrawn",
    "POSITION_CLOSED": "withdrawn",
    "JOB_CANCELLED": "withdrawn",
}

EMAIL_TYPE_TO_DETAIL: dict[str, str] = {
    "application_confirmation": "APPLICATION_RECEIVED",
    "application_received": "APPLICATION_RECEIVED",
    "application_under_review": "APPLICATION_UNDER_REVIEW",
    "assessment": "ASSESSMENT_INVITATION",
    "assessment_completed": "ASSESSMENT_COMPLETED",
    "interview_invite": "INTERVIEW_INVITATION",
    "interview_scheduled": "INTERVIEW_SCHEDULED",
    "interview_rescheduled": "INTERVIEW_RESCHEDULED",
    "interview_completed": "INTERVIEW_COMPLETED",
    "information_request": "ADDITIONAL_INFORMATION_REQUESTED",
    "on_hold": "APPLICATION_ON_HOLD",
    "withdrawn": "APPLICATION_WITHDRAWN",
    "rejection": "REJECTED",
    "offer": "OFFER_RECEIVED",
    "offer_accepted": "OFFER_ACCEPTED",
    "offer_declined": "OFFER_DECLINED",
    "position_closed": "POSITION_CLOSED",
    "job_cancelled": "JOB_CANCELLED",
}

DIMENSION_WEIGHTS: dict[str, dict[str, int]] = {
    "job_listing": {
        "careers_or_ats_url": 20,
        "repeated_job_cards": 25,
        "job_titles": 15,
        "job_links": 15,
        "location_or_department": 10,
        "listing_heading_or_filters": 10,
        "apply_or_view_actions": 5,
    },
    "job_details": {
        "job_identifier": 15,
        "valid_title": 20,
        "job_description": 20,
        "company": 10,
        "location": 10,
        "responsibilities_or_requirements": 10,
        "apply_action": 5,
        "employment_or_experience": 5,
        "ats_or_schema": 5,
    },
    "application_form": {
        "previous_job_session": 15,
        "apply_action_recorded": 15,
        "same_job_context": 10,
        "application_url_or_ats": 10,
        "candidate_identity_fields": 10,
        "resume_upload_field": 10,
        "education_or_experience_fields": 10,
        "job_specific_questions": 10,
        "application_dom": 5,
        "continue_or_save_action": 5,
    },
    "form_filling": {
        "identity_populated": 25,
        "resume_uploaded": 25,
        "required_fields_progress": 20,
        "experience_or_education_populated": 15,
        "questions_answered": 15,
    },
    "review_page": {
        "previous_form_chain": 20,
        "review_heading": 15,
        "candidate_summary": 15,
        "resume_summary": 10,
        "questions_summary": 10,
        "edit_actions": 10,
        "final_submit_action": 10,
        "review_route_or_step": 10,
    },
    "submission_confirmation": {
        "active_session": 20,
        "confirmation_phrase": 25,
        "job_title_match": 15,
        "company_match": 15,
        "reference_id": 15,
        "success_route": 10,
    },
    "email_confirmation": {
        "company_match": 20,
        "job_title_match": 20,
        "candidate_account": 15,
        "application_id": 20,
        "requisition_id": 10,
        "time_window": 5,
        "confirmation_wording": 10,
    },
}

Decision = Literal["confirmed", "probable", "weak", "rejected"]


def _decision(score: float) -> Decision:
    if score >= 85:
        return "confirmed"
    if score >= 50:
        return "probable"
    if score >= 30:
        return "weak"
    return "rejected"


def score_dimension(
    dimension: str,
    hits: list[dict[str, Any]],
    *,
    negatives: list[str] | None = None,
    missing: list[str] | None = None,
    patterns: list[str] | None = None,
    verified_terminal: bool = False,
) -> dict[str, Any]:
    weights = DIMENSION_WEIGHTS.get(dimension, {})
    seen: set[str] = set()
    evidence: list[str] = []
    raw = 0
    for hit in hits:
        group = str(hit.get("group") or "")
        if not group or group in seen:
            continue
        seen.add(group)
        allowed = int(weights.get(group, hit.get("points") or 0))
        points = min(int(hit.get("points") or 0), allowed)
        raw += max(0, points)
        label = str(hit.get("label") or group)
        evidence.append(label)
    total = sum(max(0, v) for v in weights.values()) or 100
    confidence = round(min(100, max(0, (raw / total) * 100)))
    if not verified_terminal:
        confidence = min(confidence, 99)
    if verified_terminal and confidence >= 85:
        confidence = 100
    return {
        "dimension": dimension,
        "confidence": confidence,
        "evidence": evidence,
        "negative_evidence": negatives or [],
        "matched_patterns": patterns or [],
        "missing_evidence": missing or [k for k in weights if k not in seen],
        "decision": _decision(confidence),
    }


def kanban_for_detail_status(detail_status: str | None, fallback: str) -> str:
    if not detail_status:
        return fallback
    return KANBAN_FOR_DETAIL.get(detail_status, fallback)


def email_retry_delays_minutes() -> tuple[int, ...]:
    return (3, 5, 10, 30)
