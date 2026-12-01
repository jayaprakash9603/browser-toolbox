from __future__ import annotations

from tests.support import client, signed_in

BASE = "/api/v1/ja"


def _payload(**overrides: object) -> dict[str, object]:
    body: dict[str, object] = {
        "title": "Backend Engineer",
        "company_name": "Acme",
        "source": "Greenhouse",
        "portal_type": "greenhouse",
        "source_type": "browser_detected",
        "url": "https://boards.greenhouse.io/acme/jobs/123?utm_source=x",
        "canonical_url": "https://boards.greenhouse.io/acme/jobs/123",
        "detection_confidence": 82.0,
    }
    body.update(overrides)
    return body


def test_save_detected_creates_saved_job_and_never_applied() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        response = api.post(f"{BASE}/jobs/save-detected", json=_payload(), headers=headers)
        assert response.status_code == 201, response.text
        body = response.json()
        assert body["status"] == "saved"
        assert body["already_existed"] is False

        app = api.get(f"{BASE}/applications/{body['application_id']}", headers=headers)
        assert app.status_code == 200, app.text
        assert app.json()["status"] == "saved"
        assert app.json()["applied_at"] is None


def test_save_detected_is_idempotent_per_canonical_url() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        first = api.post(f"{BASE}/jobs/save-detected", json=_payload(), headers=headers).json()
        second = api.post(
            f"{BASE}/jobs/save-detected",
            json=_payload(title="Backend Engineer (repost)"),
            headers=headers,
        )
        assert second.status_code == 201, second.text
        assert second.json()["application_id"] == first["application_id"]
        assert second.json()["already_existed"] is True


def test_save_detected_ignores_client_supplied_status() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        response = api.post(
            f"{BASE}/jobs/save-detected",
            json={**_payload(canonical_url="https://boards.greenhouse.io/acme/jobs/999"), "status": "applied"},
            headers=headers,
        )
        assert response.status_code == 201, response.text
        assert response.json()["status"] == "saved"


def test_save_detected_rejects_out_of_range_confidence() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        response = api.post(
            f"{BASE}/jobs/save-detected",
            json=_payload(detection_confidence=150),
            headers=headers,
        )
        assert response.status_code == 422


def test_lookup_job_by_url_reports_saved_posting() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        created = api.post(f"{BASE}/jobs/save-detected", json=_payload(), headers=headers).json()
        hit = api.get(
            f"{BASE}/jobs/by-url",
            params={"url": "https://boards.greenhouse.io/acme/jobs/123?utm_source=x"},
            headers=headers,
        )
        assert hit.status_code == 200, hit.text
        body = hit.json()
        assert body["saved"] is True
        assert body["application_id"] == created["application_id"]
        assert body["status"] == "saved"
        fetched = api.get(f"{BASE}/jobs/{created['job_id']}", headers=headers)
        assert fetched.status_code == 200, fetched.text

        miss = api.get(
            f"{BASE}/jobs/by-url",
            params={"url": "https://boards.greenhouse.io/acme/jobs/does-not-exist"},
            headers=headers,
        )
        assert miss.status_code == 200, miss.text
        assert miss.json()["saved"] is False


def test_mark_applied_detected_creates_applied_and_upgrades_saved() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        saved = api.post(f"{BASE}/jobs/save-detected", json=_payload(), headers=headers)
        assert saved.status_code == 201, saved.text
        assert saved.json()["status"] == "saved"

        applied = api.post(
            f"{BASE}/jobs/mark-applied-detected",
            json=_payload(),
            headers=headers,
        )
        assert applied.status_code == 201, applied.text
        body = applied.json()
        assert body["status"] == "applied"
        assert body["application_id"] == saved.json()["application_id"]
        assert body["already_existed"] is True

        app = api.get(f"{BASE}/applications/{body['application_id']}", headers=headers)
        assert app.status_code == 200, app.text
        assert app.json()["status"] == "applied"
        assert app.json()["applied_at"] is not None


def test_save_detected_requires_title() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        response = api.post(f"{BASE}/jobs/save-detected", json=_payload(title=""), headers=headers)
        assert response.status_code == 422
