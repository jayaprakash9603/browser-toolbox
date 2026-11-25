from __future__ import annotations

from tests.support import client, signed_in


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        headers = signed_in(api)
        assert api.post("/api/v1/export/jobs.csv", headers=headers).status_code == 404


def test_jobs_csv_and_import_preview() -> None:
    with client({"export": {"enabled": True}}) as api:
        headers = signed_in(api)
        csv_response = api.post("/api/v1/export/jobs.csv", headers=headers)
        assert csv_response.status_code == 200
        assert "text/csv" in csv_response.headers["content-type"]
        assert "job_id,title" in csv_response.text

        preview = api.post(
            "/api/v1/export/import/preview",
            json={"rows": [{"title": "Engineer"}]},
            headers=headers,
        )
        assert preview.status_code == 200
        assert preview.json()["status"] == "stub"
