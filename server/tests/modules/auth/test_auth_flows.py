from __future__ import annotations

from tests.support import (
    PASSWORD,
    bearer,
    client,
    last_mail,
    login,
    register,
    token_from,
)


def test_register_verify_login_and_refresh_rotation() -> None:
    email = "rot@example.com"
    with client() as api:
        register(api, email, verify=False)
        token = token_from(last_mail(api, email))
        assert api.post("/api/v1/auth/email/verify", json={"token": token}).status_code == 200

        first = login(api, email)
        second = api.post(
            "/api/v1/auth/refresh", json={"refresh_token": first["refresh_token"]}
        ).json()
        assert "access_token" in second

        me = api.get("/api/v1/users/me", headers=bearer(second))
        assert me.status_code == 200
        assert me.json()["email"] == email

        reuse = api.post("/api/v1/auth/refresh", json={"refresh_token": first["refresh_token"]})
        assert reuse.status_code == 401


def test_password_reset_is_single_use() -> None:
    email = "reset@example.com"
    with client() as api:
        register(api, email)
        forgot = api.post("/api/v1/auth/password/forgot", json={"email": email})
        assert forgot.status_code == 202
        token = token_from(last_mail(api, email))

        validated = api.post("/api/v1/auth/password/reset/validate", json={"token": token})
        assert validated.status_code == 200

        new_password = "another-horse-battery-staple"
        reset = api.post(
            "/api/v1/auth/password/reset",
            json={"token": token, "password": new_password},
        )
        assert reset.status_code == 204

        again = api.post(
            "/api/v1/auth/password/reset",
            json={"token": token, "password": "third-horse-battery-staple"},
        )
        assert again.status_code in (400, 422)

        old_login = api.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
        assert old_login.status_code == 401
        assert login(api, email, new_password)["access_token"]


def test_capabilities_etag() -> None:
    with client() as api:
        register(api, "cap@example.com")
        headers = bearer(login(api, "cap@example.com"))
        first = api.get("/api/v1/meta/capabilities", headers=headers)
        etag = first.headers.get("etag")
        assert etag
        second = api.get("/api/v1/meta/capabilities", headers={**headers, "If-None-Match": etag})
        assert second.status_code == 304


def test_idempotent_register() -> None:
    email = "idem@example.com"
    with client() as api:
        body = {"email": email, "password": PASSWORD}
        key = "signup-once"
        first = api.post("/api/v1/auth/register", json=body, headers={"Idempotency-Key": key})
        second = api.post("/api/v1/auth/register", json=body, headers={"Idempotency-Key": key})
        assert first.status_code == 202
        assert second.status_code == first.status_code
        assert second.json() == first.json()
