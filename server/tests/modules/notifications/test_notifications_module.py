from __future__ import annotations

from tests.support import client, signed_in


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        headers = signed_in(api)
        assert api.get("/api/v1/notifications", headers=headers).status_code == 404


def test_lists_notifications_and_preferences_stub() -> None:
    with client({"notifications": {"enabled": True}}) as api:
        headers = signed_in(api)
        listed = api.get("/api/v1/notifications", headers=headers)
        assert listed.status_code == 200
        assert listed.json() == []

        prefs = api.get("/api/v1/notifications/preferences", headers=headers)
        assert prefs.status_code == 200
        assert prefs.json()["status"] == "stub"
