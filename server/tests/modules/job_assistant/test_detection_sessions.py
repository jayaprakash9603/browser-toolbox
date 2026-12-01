from __future__ import annotations

from tests.support import client, signed_in

BASE = "/api/v1/ja"


def test_upsert_detection_session_and_timeline() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        saved = api.post(
            f"{BASE}/jobs/save-detected",
            json={
                "title": "Staff Engineer",
                "company_name": "Acme",
                "url": "https://jobs.acme.test/jobs/1",
                "canonical_url": "https://jobs.acme.test/jobs/1",
                "detection_confidence": 80,
            },
            headers=headers,
        )
        assert saved.status_code == 201, saved.text
        app_id = saved.json()["application_id"]

        upsert = api.post(
            f"{BASE}/detection/sessions",
            json={
                "sessionId": "jas_abc123",
                "chainStage": "JOB_DETAILS",
                "state": "VIEWING_JOB",
                "jobTitle": "Staff Engineer",
                "companyName": "Acme",
                "canonicalUrl": "https://jobs.acme.test/jobs/1",
                "applicationId": app_id,
                "redirectUrls": ["https://jobs.acme.test/jobs/1"],
                "evidence": {"job_details": {"confidence": 82}},
            },
            headers=headers,
        )
        assert upsert.status_code == 200, upsert.text
        session_id = upsert.json()["id"]
        assert upsert.json()["client_session_id"] == "jas_abc123"

        again = api.post(
            f"{BASE}/detection/sessions",
            json={
                "sessionId": "jas_abc123",
                "chainStage": "APPLICATION_STARTED",
                "applicationId": app_id,
            },
            headers=headers,
        )
        assert again.status_code == 200, again.text
        assert again.json()["id"] == session_id
        assert again.json()["chain_stage"] == "APPLICATION_STARTED"

        fetched = api.get(f"{BASE}/detection/sessions/jas_abc123", headers=headers)
        assert fetched.status_code == 200, fetched.text

        timeline = api.get(f"{BASE}/applications/{app_id}/timeline", headers=headers)
        assert timeline.status_code == 200, timeline.text
        body = timeline.json()
        assert body["application_id"] == app_id
        assert any(item["client_session_id"] == "jas_abc123" for item in body["sessions"])


def test_schedule_email_verification() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        saved = api.post(
            f"{BASE}/jobs/mark-applied-detected",
            json={
                "title": "Staff Engineer",
                "company_name": "Acme",
                "url": "https://jobs.acme.test/jobs/2",
                "canonical_url": "https://jobs.acme.test/jobs/2",
                "detection_confidence": 88,
            },
            headers=headers,
        )
        assert saved.status_code == 201, saved.text
        app_id = saved.json()["application_id"]

        scheduled = api.post(
            f"{BASE}/email-verification/schedule",
            json={"application_id": app_id},
            headers=headers,
        )
        assert scheduled.status_code == 200, scheduled.text
        task_id = scheduled.json()["id"]
        assert scheduled.json()["status"] == "pending"

        fetched = api.get(f"{BASE}/email-verification/{task_id}", headers=headers)
        assert fetched.status_code == 200
        assert fetched.json()["application_id"] == app_id

        app = api.get(f"{BASE}/applications/{app_id}", headers=headers)
        assert app.json()["email_confirmation_status"] == "pending"
        assert app.json()["submission_status"] == "SUBMISSION_PENDING"
