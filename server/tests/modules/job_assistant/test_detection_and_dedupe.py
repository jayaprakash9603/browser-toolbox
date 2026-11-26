from __future__ import annotations

from app.modules.job_assistant.domain.applications import decide_automated_status_update
from app.modules.job_assistant.domain.confidence import decide_browser_event_action
from app.modules.job_assistant.domain.dedupe import (
    DedupeCandidate,
    canonicalize_url,
    score_duplicate_match,
)
from tests.support import client, signed_in

BASE = "/api/v1/ja"


def test_url_canonicalization_and_dedupe_scoring() -> None:
    u1 = canonicalize_url(
        "https://boards.greenhouse.io/acme/jobs/12345?utm_source=linkedin&gh_jid=12345"
    )
    u2 = canonicalize_url("https://boards.greenhouse.io/acme/jobs/12345/?ref=twitter")
    assert u1 == "https://boards.greenhouse.io/acme/jobs/12345?gh_jid=12345"
    assert u2 == "https://boards.greenhouse.io/acme/jobs/12345"

    existing = DedupeCandidate(
        company_name="Acme Corporation",
        job_title="Senior Backend Engineer",
        job_url="https://boards.greenhouse.io/acme/jobs/12345",
        external_application_id="APP-998877",
        requisition_id="REQ-42",
    )
    id_score, id_reason = score_duplicate_match(
        DedupeCandidate(
            company_name="Acme",
            job_title="Backend Engineer",
            external_application_id="APP-998877",
        ),
        existing,
    )
    assert id_score >= 0.95
    assert id_reason == "exact_application_id"

    fuzzy_score, _ = score_duplicate_match(
        DedupeCandidate(
            company_name="Acme Corp",
            job_title="Senior Backend Engineer",
        ),
        existing,
    )
    assert fuzzy_score >= 0.85


def test_submission_gate_and_manual_override_protection() -> None:
    # Form completion alone without submission evidence must NOT auto-create applied
    form_only = decide_browser_event_action(
        event_type="FORM_COMPLETED",
        state="FORM_COMPLETED",
        overall_confidence=68.0,
        submission_confidence=10.0,
        has_title=True,
        has_company=True,
    )
    assert form_only.action == "record_only"
    assert form_only.target_status is None

    # Strong confirmation creates confirmed application
    confirmed = decide_browser_event_action(
        event_type="CONFIRMATION_DETECTED",
        state="CONFIRMED",
        overall_confidence=92.0,
        submission_confidence=88.0,
        has_title=True,
        has_company=True,
    )
    assert confirmed.action == "create_or_update_application"
    assert confirmed.target_status == "confirmed"

    # Manual status override protects against conflicting automated updates
    conflict = decide_automated_status_update(
        "interviewing",
        "confirmed",
        manual_status_override=True,
    )
    assert conflict == "conflict"

    # Forward non-overridden progression is allowed
    forward = decide_automated_status_update(
        "applied",
        "confirmed",
        manual_status_override=False,
    )
    assert forward == "apply"


def test_application_event_ingestion_dedupe_review_and_analytics() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)

        strong_event = {
            "idempotencyKey": "evt-greenhouse-001",
            "eventType": "CONFIRMATION_DETECTED",
            "state": "CONFIRMED",
            "classification": "APPLICATION_SUCCESS",
            "job": {
                "jobTitle": "Staff Platform Engineer",
                "companyName": "Stripe",
                "portalName": "Greenhouse",
                "jobLocation": "San Francisco, CA",
                "workMode": "hybrid",
                "originalJobUrl": "https://boards.greenhouse.io/stripe/jobs/9001?utm_source=x",
                "applicationUrl": "https://boards.greenhouse.io/stripe/jobs/9001/confirmation",
                "requisitionId": "REQ-9001",
            },
            "formSummary": {
                "resumeUploaded": True,
                "resumeFileName": "resume_2026.pdf",
                "populatedFields": 8,
            },
            "confirmation": {
                "detected": True,
                "strong": True,
                "identifiers": {
                    "applicationId": "STR-2026-88",
                    "referenceNumber": "REF-88",
                },
            },
            "confidence": {
                "overallScore": 94,
                "portalConfidence": 95,
                "jobIdentityConfidence": 92,
                "intentConfidence": 90,
                "submissionConfidence": 95,
            },
        }

        res1 = api.post(f"{BASE}/application-events", json=strong_event, headers=headers)
        assert res1.status_code == 200, res1.text
        body1 = res1.json()
        assert body1["status"] == "create_or_update_application"
        app_id = body1["application_id"]
        assert app_id

        # Same idempotency key is deduplicated
        dup_key = api.post(f"{BASE}/application-events", json=strong_event, headers=headers)
        assert dup_key.status_code == 200
        assert dup_key.json()["status"] == "deduplicated"
        assert dup_key.json()["application_id"] == app_id

        # Second event with new idempotency key for same job merges cleanly without duplicating
        second_event = {**strong_event, "idempotencyKey": "evt-greenhouse-002"}
        res2 = api.post(f"{BASE}/application-events", json=second_event, headers=headers)
        assert res2.status_code == 200
        assert res2.json()["application_id"] == app_id

        # Only 1 application exists, and detail includes resume metadata & confidence
        apps = api.get(f"{BASE}/applications", headers=headers).json()["data"]
        assert len(apps) == 1
        detail = api.get(f"{BASE}/applications/{app_id}", headers=headers).json()
        assert detail["company_name"] == "Stripe"
        assert detail["status"] == "confirmed"
        assert detail["resume_filename"] == "resume_2026.pdf"
        assert detail["external_application_id"] == "STR-2026-88"

        # Patch notes & verify manual status override
        patched = api.patch(
            f"{BASE}/applications/{app_id}",
            json={"notes": "Referred by Maya", "status": "interview_scheduled"},
            headers=headers,
        )
        assert patched.status_code == 200
        assert patched.json()["notes"] == "Referred by Maya"
        assert patched.json()["manual_status_override"] is True

        # Weak signal routes to review queue, then resolves to confirmed application
        weak_event = {
            "idempotencyKey": "evt-weak-001",
            "eventType": "SUBMISSION_ATTEMPTED",
            "state": "SUBMISSION_ATTEMPTED",
            "classification": "JOB_APPLICATION_FORM",
            "job": {
                "jobTitle": "Frontend Architect",
                "companyName": "Linear",
                "portalName": "Ashby",
                "originalJobUrl": "https://jobs.ashbyhq.com/linear/abc",
                "applicationUrl": "https://jobs.ashbyhq.com/linear/abc/application",
            },
            "confidence": {
                "overallScore": 58,
                "submissionConfidence": 58,
            },
        }
        weak_res = api.post(f"{BASE}/application-events", json=weak_event, headers=headers)
        assert weak_res.status_code == 200
        assert weak_res.json()["review_required"] is True

        queue = api.get(f"{BASE}/review-queue", headers=headers).json()
        assert len(queue) == 1
        cand_id = queue[0]["id"]
        resolved = api.post(
            f"{BASE}/review-queue/{cand_id}/resolve",
            json={
                "action": "confirm",
                "company_name": "Linear",
                "job_title": "Frontend Architect",
                "status": "applied",
            },
            headers=headers,
        )
        assert resolved.status_code == 200
        assert api.get(f"{BASE}/review-queue", headers=headers).json() == []

        # Detection settings round-trip
        settings_patch = api.patch(
            f"{BASE}/detection-settings",
            json={"enabled": True, "blockedDomains": ["bank.example.com"]},
            headers=headers,
        )
        assert settings_patch.status_code == 200
        assert settings_patch.json()["blockedDomains"] == ["bank.example.com"]

        # Analytics returns 7+ KPI metrics
        analytics = api.get(f"{BASE}/analytics", headers=headers).json()
        assert analytics["kpis"]["applications_total"] == 2
        assert "by_portal" in analytics
        assert "by_status" in analytics
