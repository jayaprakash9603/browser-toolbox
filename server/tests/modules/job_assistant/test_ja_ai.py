from __future__ import annotations

from app.modules.job_assistant.adapters.inbound.ai_http import _grounded_keywords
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


def test_ats_keywords_fail_closed_when_model_output_is_unusable() -> None:
    # The fake provider does not return a `keywords` list, so the endpoint must surface an error
    # instead of a successful-looking empty stream.
    with client(
        {"job_assistant": {"enabled": True}, "ai": {"enabled": True, "provider": "fake"}}
    ) as api:
        headers = signed_in(api)
        response = api.post(
            "/api/v1/ja/ai/ats-keywords/stream",
            json={"text": "Senior Python developer with FastAPI", "consent": True},
            headers=headers,
        )
        assert response.status_code == 503
        assert response.json()["code"] == "ai.invalid_output"


def test_grounded_keywords_drop_ungrounded_duplicate_and_malformed_items() -> None:
    selection = "Senior Python developer with FastAPI and PostgreSQL experience."
    raw = [
        {"text": "Python", "category": "technical_skill", "excerpt": "Senior Python developer"},
        {"text": "python", "category": "technical_skill", "excerpt": None},
        {"text": "Kubernetes", "category": "tool", "excerpt": None},
        {"text": "FastAPI", "category": "not-a-category", "excerpt": None},
        {"text": "PostgreSQL", "category": "tool", "excerpt": "invented quote"},
    ]
    kept, dropped = _grounded_keywords(raw, selection)
    assert [item.text for item in kept] == ["Python", "PostgreSQL"]
    assert kept[0].excerpt == "Senior Python developer"
    assert kept[1].excerpt is None
    # Kubernetes (ungrounded) and FastAPI (invalid category) are counted; the duplicate is not.
    assert dropped == 2
