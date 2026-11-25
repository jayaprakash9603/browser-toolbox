from __future__ import annotations

from tests.support import client, signed_in

BASE = "/api/v1/ja"


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        headers = signed_in(api)
        assert api.get(f"{BASE}/jobs", headers=headers).status_code == 404


def test_creates_job_and_transitions_application() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        job = api.post(
            f"{BASE}/jobs",
            json={"title": "Backend Engineer", "company_name": "Acme"},
            headers=headers,
        )
        assert job.status_code == 201, job.text
        job_id = job.json()["id"]

        application = api.post(
            f"{BASE}/applications",
            json={"job_id": job_id, "title": "Backend Engineer", "status": "saved"},
            headers=headers,
        )
        assert application.status_code == 201, application.text
        app_id = application.json()["id"]
        assert application.json()["status"] == "saved"

        moved = api.post(
            f"{BASE}/applications/{app_id}/transition",
            json={"status": "applied"},
            headers=headers,
        )
        assert moved.status_code == 200, moved.text
        assert moved.json()["status"] == "applied"

        undone = api.post(f"{BASE}/applications/{app_id}/undo", headers=headers)
        assert undone.status_code == 200, undone.text
        assert undone.json()["status"] == "saved"


def test_autofill_memory_endpoint() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        response = api.get(f"{BASE}/profile/autofill-memory", headers=headers)
        assert response.status_code == 200
        body = response.json()
        assert body["source"] == "job_assistant"
        assert "global" in body


def test_dashboard_overview_kpis() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        overview = api.get(f"{BASE}/dashboard/overview", headers=headers)
        assert overview.status_code == 200, overview.text
        body = overview.json()
        assert body["period"] == "30d"
        assert "applications_total" in body["kpis"]
        assert body["placeholders"] is True
