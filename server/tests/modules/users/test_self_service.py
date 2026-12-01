from __future__ import annotations

import pytest

from app.modules.users.adapters.outbound.avatar_storage import sniff_avatar
from app.modules.users.domain.users import AvatarValidationError, User
from tests.support import PASSWORD, bearer, bootstrap_admin, client, login, register

PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00"
    b"\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _user(**overrides: object) -> User:
    values: dict[str, object] = {
        "id": "u1",
        "email": "a@example.com",
        "display_name": "Ada",
        "password_hash": None,
        "status": "active",
        "roles": frozenset({"user"}),
    }
    values.update(overrides)
    return User(**values)  # type: ignore[arg-type]


def test_sniff_avatar_accepts_png_magic() -> None:
    mime, suffix = sniff_avatar(PNG, "image/png")
    assert mime == "image/png"
    assert suffix == ".png"


def test_sniff_avatar_rejects_empty() -> None:
    with pytest.raises(AvatarValidationError):
        sniff_avatar(b"", "image/png")


def test_picture_url_prefers_upload_over_google() -> None:
    uploaded = _user(
        avatar_url="upload:jpg|image/jpeg",
        google_picture_url="https://lh3.googleusercontent.com/photo",
    )
    assert uploaded.avatar_uploaded is True
    assert uploaded.picture_url is None

    google_only = _user(google_picture_url="https://lh3.googleusercontent.com/photo")
    assert google_only.avatar_uploaded is False
    assert google_only.picture_url == "https://lh3.googleusercontent.com/photo"


def test_avatar_upload_sessions_identities_and_deactivate() -> None:
    email = "self-service@example.com"
    with client() as api:
        register(api, email)
        headers = bearer(login(api, email))

        me = api.get("/api/v1/users/me", headers=headers)
        assert me.status_code == 200
        assert me.json()["avatar_uploaded"] is False
        assert me.json()["avatar_url"] is None

        upload = api.post(
            "/api/v1/users/me/avatar",
            headers=headers,
            files={"file": ("me.png", PNG, "image/png")},
        )
        assert upload.status_code == 200, upload.text
        assert upload.json()["avatar_uploaded"] is True

        photo = api.get("/api/v1/users/me/avatar", headers=headers)
        assert photo.status_code == 200
        assert photo.headers["content-type"].startswith("image/")
        assert photo.content.startswith(b"\x89PNG")

        sessions = api.get("/api/v1/auth/sessions", headers=headers)
        assert sessions.status_code == 200
        assert any(item["current"] for item in sessions.json())

        identities = api.get("/api/v1/auth/identities", headers=headers)
        assert identities.status_code == 200
        assert identities.json() == []

        cleared = api.delete("/api/v1/users/me/avatar", headers=headers)
        assert cleared.status_code == 200
        assert cleared.json()["avatar_uploaded"] is False

        deactivated = api.post("/api/v1/users/me/deactivate", headers=headers)
        assert deactivated.status_code == 200, deactivated.text
        assert deactivated.json()["status"] == "suspended"

        again = api.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
        assert again.status_code == 403


def test_user_can_delete_own_account() -> None:
    email = "delete-me@example.com"
    with client() as api:
        register(api, email)
        headers = bearer(login(api, email))
        deleted = api.delete("/api/v1/users/me", headers=headers)
        assert deleted.status_code == 204
        again = api.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
        assert again.status_code == 401


def test_last_admin_cannot_deactivate() -> None:
    with client() as api:
        headers = bootstrap_admin(api)
        response = api.post("/api/v1/users/me/deactivate", headers=headers)
        assert response.status_code == 409
