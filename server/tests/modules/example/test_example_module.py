from __future__ import annotations

from tests.support import client, signed_in

NOTES = "/api/v1/example/notes"


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        headers = signed_in(api)
        assert api.get(NOTES, headers=headers).status_code == 404
        assert api.get("/api/v1/meta/health").json()["status"] == "ok"
        plan = api.app.state.module_plan  # type: ignore[attr-defined]
        assert "example" in {info.id for info in plan.dormant}


def test_requires_a_signed_in_user() -> None:
    with client({"example": {"enabled": True}}) as api:
        response = api.get(NOTES)

    assert response.status_code == 401
    assert response.headers["content-type"].startswith("application/problem+json")


def test_creates_and_lists_only_the_callers_notes() -> None:
    with client({"example": {"enabled": True}}) as api:
        alice = signed_in(api, "alice@example.com")
        bob = signed_in(api, "bob@example.com")
        created = api.post(NOTES, json={"title": "  First  ", "body": "hello"}, headers=alice)
        listed_by_alice = api.get(NOTES, headers=alice)
        listed_by_bob = api.get(NOTES, headers=bob)

    assert created.status_code == 201
    assert created.json()["title"] == "First"
    assert len(created.json()["id"]) == 36
    assert [note["title"] for note in listed_by_alice.json()] == ["First"]
    assert listed_by_bob.json() == []


def test_enforces_domain_rules_and_module_settings() -> None:
    with client({"example": {"enabled": True, "max_notes": 1}}) as api:
        headers = signed_in(api)
        blank = api.post(NOTES, json={"title": "   "}, headers=headers)
        first = api.post(NOTES, json={"title": "One"}, headers=headers)
        over_limit = api.post(NOTES, json={"title": "Two"}, headers=headers)

    assert blank.status_code == 422
    assert blank.json()["code"] == "example.note_rejected"
    assert first.status_code == 201
    assert over_limit.status_code == 409
    assert over_limit.json()["code"] == "example.note_limit"
