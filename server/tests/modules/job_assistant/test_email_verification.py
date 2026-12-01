from datetime import timedelta

from app.core.clock import utcnow
from app.modules.job_assistant.domain.detection import email_retry_delays_minutes, score_dimension
from tests.support import client, signed_in

BASE = "/api/v1/ja"


def test_retry_schedule_is_3_5_10_30() -> None:
    assert email_retry_delays_minutes() == (3, 5, 10, 30)
    assert utcnow() + timedelta(minutes=3) > utcnow()


def test_email_confirmation_score_requires_independent_groups() -> None:
    scored = score_dimension(
        "email_confirmation",
        [
            {"group": "company_match", "label": "Company", "points": 20},
            {"group": "company_match", "label": "Company again", "points": 20},
            {"group": "job_title_match", "label": "Title", "points": 20},
        ],
    )
    assert scored["confidence"] < 100
    assert scored["evidence"] == ["Company", "Title"]


def test_mark_applied_schedules_verification() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        created = api.post(
            f"{BASE}/jobs/mark-applied-detected",
            json={
                "title": "Staff Engineer",
                "company_name": "Acme",
                "url": "https://jobs.acme.test/jobs/verify",
                "canonical_url": "https://jobs.acme.test/jobs/verify",
                "detection_confidence": 88,
            },
            headers=headers,
        )
        assert created.status_code == 201, created.text
        app_id = created.json()["application_id"]
        app = api.get(f"{BASE}/applications/{app_id}", headers=headers).json()
        assert app["status"] == "applied"
        assert app["submission_status"] == "SUBMISSION_PENDING"
        assert app["email_confirmation_status"] == "pending"
