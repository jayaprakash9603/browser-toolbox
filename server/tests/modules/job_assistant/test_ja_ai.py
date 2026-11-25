from __future__ import annotations

from tests.support import client, signed_in


def test_ats_keywords_stream_requires_consent() -> None:
    with client({"job_assistant": {"enabled": True}, "ai": {"enabled": True}}) as api:
        headers = signed_in(api)
        denied = api.post(
            "/api/v1/ja/ai/ats-keywords/stream",
            json={"text": "Python FastAPI engineer", "consent": False},
            headers=headers,
        )
        assert denied.status_code == 422


def test_ats_keywords_stream_events() -> None:
    with client({"job_assistant": {"enabled": True}, "ai": {"enabled": True}}) as api:
        headers = signed_in(api)
        with api.stream(
            "POST",
            "/api/v1/ja/ai/ats-keywords/stream",
            json={"text": "Senior Python developer with FastAPI", "consent": True},
            headers=headers,
        ) as response:
            assert response.status_code == 200
            body = "".join(response.iter_text())
            assert "event: keyword" in body
            assert "Python" in body or "FastAPI" in body
