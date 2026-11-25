from __future__ import annotations

from tests.support import client, signed_in

BASE = "/api/v1/email"


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        headers = signed_in(api)
        assert api.get(f"{BASE}/accounts", headers=headers).status_code == 404


def test_connect_sync_and_checkpoint() -> None:
    with client({"email": {"enabled": True}}) as api:
        headers = signed_in(api)
        created = api.post(
            f"{BASE}/accounts",
            json={"address": "seeker@example.com", "access_token": "app-password-stub"},
            headers=headers,
        )
        assert created.status_code == 201, created.text
        body = created.json()
        assert body["address"] == "seeker@example.com"
        assert body["provider"] == "imap"
        assert "access_token" not in body
        account_id = body["id"]

        synced = api.post(f"{BASE}/accounts/{account_id}/sync", headers=headers)
        assert synced.status_code == 200, synced.text
        sync_body = synced.json()
        assert sync_body["status"] == "stub"
        assert sync_body["messages"]
        assert sync_body["next_uid"]

        checkpoint = api.get(f"{BASE}/accounts/{account_id}/checkpoint", headers=headers)
        assert checkpoint.status_code == 200
        assert checkpoint.json()["last_uid"] == sync_body["next_uid"]
