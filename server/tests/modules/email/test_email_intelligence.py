from __future__ import annotations

from datetime import UTC, datetime

import pytest

from app.modules.email.api import EMAIL_SERVICE
from app.modules.email.application.ports import SyncMessage
from app.modules.email.domain.classifier import classify_job_email
from app.modules.email.domain.matcher import match_email_to_applications
from tests.support import client, signed_in

EMAIL_BASE = "/api/v1/email"
JA_BASE = "/api/v1/ja"


def test_email_classifier_categories_and_false_rejection_guard() -> None:
    conf = classify_job_email(
        subject="Thank you for applying to Datadog - Staff Engineer (Ref #DD-771)",
        snippet="We have received your application for the Staff Engineer position at Datadog.",
        sender_name="Datadog Recruiting",
        sender_email="no-reply@greenhouse.io",
    )
    assert conf.is_job_related is True
    assert conf.email_type == "application_confirmation"
    assert conf.suggested_status == "confirmed"
    assert conf.application_id == "DD-771"

    # CRITICAL false-rejection guard: reschedule apology must NOT be classified as rejection!
    resched = classify_job_email(
        subject="Rescheduling our interview for Senior Backend Engineer",
        snippet=(
            "Unfortunately, we need to reschedule our interview to Thursday at 2:00 PM "
            "due to a calendar conflict. Zoom link: https://zoom.us/j/123456789"
        ),
        sender_name="Jane Recruiter",
        sender_email="jane@acme.com",
    )
    assert resched.email_type != "rejection"
    assert resched.email_type in ("interview_rescheduled", "interview_invitation")
    assert resched.meeting_link == "https://zoom.us/j/123456789"

    # Genuine rejection
    rej = classify_job_email(
        subject="Update on your application at Acme",
        snippet=(
            "After careful review, we have decided not to move forward with your application "
            "at this time."
        ),
        sender_email="careers@acme.com",
    )
    assert rej.email_type == "rejection"
    assert rej.suggested_status == "rejected"

    # Offer
    offer = classify_job_email(
        subject="Formal Offer of Employment from Vercel",
        snippet="We are excited to extend you a formal job offer for Staff Frontend Engineer.",
        sender_email="people@vercel.com",
    )
    assert offer.email_type == "offer_received"
    assert offer.suggested_status == "offer"

    # Marketing / job alert digest must be ignored
    digest = classify_job_email(
        subject="Top 10 new jobs matching your profile this week",
        snippet="Weekly job alert: recommended jobs for you on LinkedIn.",
        sender_email="jobalerts-noreply@linkedin.com",
    )
    assert digest.is_job_related is False
    assert digest.email_type == "marketing_or_unrelated"


def test_six_tier_email_matcher_and_ambiguity_guard() -> None:
    now = datetime(2026, 11, 20, 12, 0, tzinfo=UTC)
    apps = [
        {
            "id": "app-stripe-1",
            "company_name": "Stripe",
            "title": "Senior Backend Engineer",
            "job_url": "https://stripe.com/jobs/1",
            "external_application_id": "APP-STR-01",
            "requisition_id": "REQ-500",
            "applied_at": now,
        },
        {
            "id": "app-stripe-2",
            "company_name": "Stripe",
            "title": "Staff Frontend Engineer",
            "job_url": "https://stripe.com/jobs/2",
            "external_application_id": "APP-STR-02",
            "requisition_id": "REQ-501",
            "applied_at": now,
        },
    ]

    # Tier 1 exact application ID beats ambiguity
    t1 = match_email_to_applications(
        company_name="Stripe",
        company_domain="stripe.com",
        job_title=None,
        application_id="APP-STR-02",
        requisition_id=None,
        received_at=now,
        applications=apps,
    )
    assert t1.match_state == "matched"
    assert t1.application_id == "app-stripe-2"
    assert t1.tier == "exact_application_id"

    # Ambiguous email with only company name when user applied to 2 roles at Stripe -> needs_review
    ambiguous = match_email_to_applications(
        company_name="Stripe",
        company_domain="stripe.com",
        job_title=None,
        application_id=None,
        requisition_id=None,
        received_at=now,
        applications=apps,
    )
    assert ambiguous.match_state == "needs_review"


@pytest.mark.asyncio
async def test_email_sync_matching_conflict_protection_and_gmail_endpoints() -> None:
    with client({"email": {"enabled": True}, "job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)

        # Create an application in Job Assistant
        app_res = api.post(
            f"{JA_BASE}/applications",
            json={
                "company_name": "Notion",
                "title": "Product Engineer",
                "status": "applied",
                "job_url": "https://notion.so/careers/product-engineer",
            },
            headers=headers,
        )
        assert app_res.status_code == 201, app_res.text
        app_id = app_res.json()["id"]

        # Connect an account & update schedule settings
        acc_res = api.post(
            f"{EMAIL_BASE}/accounts",
            json={"address": "candidate@example.com", "access_token": "stub-secret-token"},
            headers=headers,
        )
        assert acc_res.status_code == 201
        account_id = acc_res.json()["id"]

        settings_res = api.patch(
            f"{EMAIL_BASE}/accounts/{account_id}/settings",
            json={"preferred_sync_hour_utc": 14, "lookback_days": 30},
            headers=headers,
        )
        assert settings_res.status_code == 200
        assert settings_res.json()["preferred_sync_hour_utc"] == 14
        assert settings_res.json()["lookback_days"] == 30

        # Unconfigured Gmail auth-url returns configured=False cleanly
        gmail_url = api.post(f"{EMAIL_BASE}/gmail/auth-url", json={}, headers=headers)
        assert gmail_url.status_code == 200
        assert gmail_url.json()["configured"] is False

        # Process realistic interview invitation via EmailService
        me = api.get("/api/v1/users/me", headers=headers).json()
        user_id = me["id"]
        email_service = api.app.state.container.resolve(EMAIL_SERVICE)  # type: ignore[attr-defined]

        batch1 = await email_service.ingest_and_process_messages(
            user_id,
            account_id,
            [
                SyncMessage(
                    uid="m-1",
                    external_message_id="gmail-msg-1",
                    sender_name="Notion Recruiting",
                    sender_email="recruiting@notion.so",
                    subject="Interview invitation for the Product Engineer role at Notion",
                    snippet=(
                        "We would like to invite you to an interview for the Product Engineer "
                        "position. Join via https://meet.google.com/abc-defg-hij"
                    ),
                    received_at=datetime.now(UTC),
                )
            ],
        )
        assert batch1["applications_updated"] == 1

        # Application status automatically moved to interview_scheduled
        detail = api.get(f"{JA_BASE}/applications/{app_id}", headers=headers).json()
        assert detail["status"] == "interview_scheduled"

        # User manually moves status to "offer" (sets manual_status_override=True)
        api.post(
            f"{JA_BASE}/applications/{app_id}/transition",
            json={"status": "offer"},
            headers=headers,
        )

        # Conflicting rejection email arrives -> MUST go to conflict review, not overwrite offer
        batch2 = await email_service.ingest_and_process_messages(
            user_id,
            account_id,
            [
                SyncMessage(
                    uid="m-2",
                    external_message_id="gmail-msg-2",
                    sender_name="Notion Recruiting",
                    sender_email="recruiting@notion.so",
                    subject="Update on your Product Engineer application at Notion",
                    snippet="We have decided not to move forward with your application.",
                    received_at=datetime.now(UTC),
                )
            ],
        )
        assert batch2["conflicts_found"] == 1
        still_offer = api.get(f"{JA_BASE}/applications/{app_id}", headers=headers).json()
        assert still_offer["status"] == "offer"

        # Conflict shows up in GET /api/v1/email/review and can be resolved with keep_manual
        review_rows = api.get(f"{EMAIL_BASE}/review", headers=headers).json()
        assert len(review_rows) == 1
        assert review_rows[0]["match_state"] == "conflict"
        resolved = api.post(
            f"{EMAIL_BASE}/review/{review_rows[0]['id']}/resolve",
            json={"action": "keep_manual", "application_id": app_id},
            headers=headers,
        )
        assert resolved.status_code == 200
        assert api.get(f"{EMAIL_BASE}/review", headers=headers).json() == []

        # Sync status endpoint returns accounts & message counts
        status_res = api.get(f"{EMAIL_BASE}/sync-status", headers=headers)
        assert status_res.status_code == 200
        assert status_res.json()["accounts"][0]["id"] == account_id
