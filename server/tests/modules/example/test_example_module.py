from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.config import ModuleSection, Settings
from app.main import create_app

NOTES = "/api/v1/example/notes"


def client(**section: object) -> TestClient:
    modules = {"example": ModuleSection.model_validate(section)} if section else {}
    return TestClient(create_app(Settings(modules=modules)))


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        assert api.get(NOTES).status_code == 404
        assert api.get("/api/v1/meta/health").json()["status"] == "ok"
        plan = api.app.state.module_plan  # type: ignore[attr-defined]
        assert "example" in {info.id for info in plan.dormant}


def test_creates_and_lists_notes_when_enabled() -> None:
    with client(enabled=True) as api:
        created = api.post(NOTES, json={"title": "  First  ", "body": "hello"})
        listed = api.get(NOTES)

    assert created.status_code == 201
    assert created.json()["title"] == "First"
    assert len(created.json()["id"]) == 36
    assert [note["title"] for note in listed.json()] == ["First"]


def test_enforces_domain_rules_and_module_settings() -> None:
    with client(enabled=True, max_notes=1) as api:
        blank = api.post(NOTES, json={"title": "   "})
        first = api.post(NOTES, json={"title": "One"})
        over_limit = api.post(NOTES, json={"title": "Two"})

    assert blank.status_code == 422
    assert first.status_code == 201
    assert over_limit.status_code == 409
