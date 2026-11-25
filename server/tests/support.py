"""Shared helpers: test settings, signed-in clients and links from the memory mailer."""

from __future__ import annotations

import functools
import re
from collections.abc import Mapping
from typing import Any

from fastapi.testclient import TestClient

from app.core.config import ModuleSection, Settings
from app.core.mail import Mail, MemoryMailer
from app.core.services import MAILER
from app.main import create_app

PASSWORD = "correct horse battery staple"
TOKEN_IN_LINK = re.compile(r"#token=([A-Za-z0-9_\-]+)")


def make_settings(
    modules: Mapping[str, Mapping[str, Any]] | None = None, **sections: Mapping[str, Any]
) -> Settings:
    """In-memory SQLite, memory mail and generous rate limits unless a test narrows them."""
    base: dict[str, dict[str, Any]] = {
        "app": {"env": "test", "public_url": "http://testserver"},
        "database": {"auto_schema": "create_all"},
        "mail": {"provider": "memory"},
        "observability": {"log_format": "console", "log_level": "WARNING"},
        "rate_limit": {"login_per_ip": 1000, "login_per_account": 100},
    }
    for key, value in sections.items():
        base[key] = {**base.get(key, {}), **value}
    module_sections = {
        key: ModuleSection.model_validate(value) for key, value in (modules or {}).items()
    }
    return Settings(**base, modules=module_sections)  # type: ignore[arg-type]


def client(
    modules: Mapping[str, Mapping[str, Any]] | None = None, **sections: Mapping[str, Any]
) -> TestClient:
    """The installed modules with admin enabled, as `config/settings.yaml` ships them."""
    settings = make_settings({"admin": {"enabled": True}, **(modules or {})}, **sections)
    return TestClient(create_app(settings))


def mailer(api: TestClient) -> MemoryMailer:
    sender = api.app.state.container.resolve(MAILER)  # type: ignore[attr-defined]
    assert isinstance(sender, MemoryMailer)
    return sender


def last_mail(api: TestClient, to: str) -> Mail:
    mail = mailer(api).last_to(to)
    assert mail is not None, f"no mail to {to}"
    return mail


def token_from(mail: Mail) -> str:
    match = TOKEN_IN_LINK.search(mail.text)
    assert match is not None, "mail has no token link"
    return match.group(1)


def register(api: TestClient, email: str, password: str = PASSWORD, *, verify: bool = True) -> None:
    response = api.post("/api/v1/auth/register", json={"email": email, "password": password})
    assert response.status_code == 202, response.text
    if verify:
        token = token_from(last_mail(api, email))
        verified = api.post("/api/v1/auth/email/verify", json={"token": token})
        assert verified.status_code == 200, verified.text


def login(api: TestClient, email: str, password: str = PASSWORD) -> dict[str, Any]:
    response = api.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def bearer(tokens: Mapping[str, Any]) -> dict[str, str]:
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def signed_in(api: TestClient, email: str = "user@example.com") -> dict[str, str]:
    register(api, email)
    return bearer(login(api, email))


def bootstrap_admin(
    api: TestClient, email: str = "admin@example.com", password: str = PASSWORD
) -> dict[str, str]:
    """Creates the first admin the way `app.cli admin bootstrap` does and signs in."""
    from app.modules.auth.api import BOOTSTRAP

    service = api.app.state.container.resolve(BOOTSTRAP)  # type: ignore[attr-defined]
    portal = api.portal
    assert portal is not None, "use the client as a context manager"
    portal.call(functools.partial(service.run, email=email, password=password))
    return bearer(login(api, email, password))


def step_up(
    api: TestClient, headers: Mapping[str, str], password: str = PASSWORD
) -> dict[str, str]:
    response = api.post("/api/v1/auth/step-up", json={"password": password}, headers=dict(headers))
    assert response.status_code == 200, response.text
    return {**headers, "X-Step-Up": response.json()["step_up_token"]}
