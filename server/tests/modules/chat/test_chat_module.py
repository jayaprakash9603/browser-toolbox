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

        listed = api.get("/api/v1/chat/conversations", headers=headers)
        assert listed.status_code == 200, listed.text
        assert any(item["id"] == conversation_id for item in listed.json())
        assert listed.json()[0]["title"] == "Demo"

        history = api.get(f"/api/v1/chat/conversations/{conversation_id}/messages", headers=headers)
        assert history.status_code == 200, history.text
        roles = [item["role"] for item in history.json()]
        assert "user" in roles
        assert "assistant" in roles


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


def test_untitled_chat_uses_first_message_as_title() -> None:
    with client({"chat": {"enabled": True}}) as api:
        headers = signed_in(api, email="history@example.com")
        created = api.post("/api/v1/chat/conversations", json={}, headers=headers)
        assert created.status_code == 201, created.text
        conversation_id = created.json()["id"]
        posted = api.post(
            f"/api/v1/chat/conversations/{conversation_id}/messages",
            json={"content": "Help me tailor a resume to a job"},
            headers=headers,
        )
        assert posted.status_code == 200, posted.text
        listed = api.get("/api/v1/chat/conversations", headers=headers)
        assert listed.status_code == 200, listed.text
        match = next(item for item in listed.json() if item["id"] == conversation_id)
        assert match["title"] == "Help me tailor a resume to a job"
