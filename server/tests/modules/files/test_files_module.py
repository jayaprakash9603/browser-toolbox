from __future__ import annotations

from tests.support import client, signed_in


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        headers = signed_in(api)
        assert (
            api.post(
                "/api/v1/files/presigned",
                json={"filename": "resume.pdf"},
                headers=headers,
            ).status_code
            == 404
        )


def test_presigned_stub_persists_metadata() -> None:
    with client({"files": {"enabled": True}}) as api:
        headers = signed_in(api)
        presigned = api.post(
            "/api/v1/files/presigned",
            json={"filename": "resume.pdf", "content_type": "application/pdf", "size_bytes": 42},
            headers=headers,
        )
        assert presigned.status_code == 200, presigned.text
        upload_id = presigned.json()["upload_id"]
        assert presigned.json()["status"] == "stub"

        meta = api.get(f"/api/v1/files/{upload_id}", headers=headers)
        assert meta.status_code == 200
        assert meta.json()["filename"] == "resume.pdf"
