from __future__ import annotations

from tests.support import client, signed_in


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        headers = signed_in(api)
        assert api.post("/api/v1/chat/conversations", json={}, headers=headers).status_code == 404


def test_streams_stub_message_events() -> None:
    with client({"chat": {"enabled": True}}) as api:
        headers = signed_in(api)
        created = api.post("/api/v1/chat/conversations", json={"title": "Demo"}, headers=headers)
        assert created.status_code == 201, created.text
        conversation_id = created.json()["id"]

        stream = api.post(
            f"/api/v1/chat/conversations/{conversation_id}/messages",
            json={"content": "hello"},
            headers=headers,
        )
        assert stream.status_code == 200, stream.text
        body = stream.text
        assert "event: status" in body
        assert "event: token" in body
        assert "event: message_end" in body
        assert "Echo:" not in body

        tools = api.get("/api/v1/chat/tools", headers=headers)
        assert tools.status_code == 200
        assert tools.json() == []


def test_streams_llm_tokens_when_ai_enabled() -> None:
    with client({"chat": {"enabled": True}, "ai": {"enabled": True, "provider": "fake"}}) as api:
        headers = signed_in(api)
        created = api.post("/api/v1/chat/conversations", json={"title": "Demo"}, headers=headers)
        assert created.status_code == 201, created.text
        conversation_id = created.json()["id"]

        stream = api.post(
            f"/api/v1/chat/conversations/{conversation_id}/messages",
            json={"content": "hello"},
            headers=headers,
        )
        assert stream.status_code == 200, stream.text
        body = stream.text
        assert "event: status" in body
        assert "event: token" in body
        assert "event: message_end" in body
        assert "Echo:" not in body
        assert "hello" in body
