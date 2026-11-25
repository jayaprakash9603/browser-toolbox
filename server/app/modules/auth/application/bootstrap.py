from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from app.core.clock import Clock, utcnow
from app.core.events.model import DomainEvent
from app.core.ports import UowFactory
from app.core.security.passwords import Passwords, password_problems
from app.core.security.tokens import TokenHasher
from app.modules.auth.application.ports import TOKEN_REPO
from app.modules.users.api import USER_REPO, normalize_email

MIN_TOKEN_LENGTH = 32
MIN_DISTINCT_CHARS = 16

Outcome = Literal["created", "promoted", "reissued", "already_admin", "refused"]


class WeakBootstrapSecret(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class BootstrapResult:
    outcome: Outcome
    user_id: str | None
    message: str
    expires_at: datetime | None = None


def token_problems(token: str) -> list[str]:
    problems: list[str] = []
    if len(token) < MIN_TOKEN_LENGTH:
        problems.append(f"the token needs at least {MIN_TOKEN_LENGTH} characters")
    if len(set(token)) < MIN_DISTINCT_CHARS:
        problems.append(f"the token needs at least {MIN_DISTINCT_CHARS} distinct characters")
    return problems


class BootstrapService:
    """Creates the first administrator. There is no default account: the operator supplies the
    email and either types a password or passes a one-time token that must be changed at first
    sign-in. Running it again for the same admin is a no-op; it never creates a second admin."""

    def __init__(
        self,
        *,
        uow: UowFactory,
        passwords: Passwords,
        hasher: TokenHasher,
        password_min_length: int,
        token_ttl: timedelta = timedelta(hours=24),
        clock: Clock = utcnow,
    ) -> None:
        self._uow = uow
        self._passwords = passwords
        self._hasher = hasher
        self._min_length = password_min_length
        self._token_ttl = token_ttl
        self._clock = clock

    async def admin_count(self) -> int:
        async with self._uow() as uow:
            return await uow.repo(USER_REPO).count_with_role("admin")

    async def run(
        self, *, email: str, password: str | None = None, token: str | None = None
    ) -> BootstrapResult:
        if (password is None) == (token is None):
            raise ValueError("pass exactly one of password or token")
        email = normalize_email(email)
        if token is not None:
            problems = token_problems(token)
        else:
            problems = password_problems(password or "", min_length=self._min_length, email=email)
        if problems:
            raise WeakBootstrapSecret("; ".join(problems))
        secret = token if token is not None else (password or "")
        now = self._clock()
        async with self._uow() as uow:
            users = uow.repo(USER_REPO)
            tokens = uow.repo(TOKEN_REPO)
            existing = await users.by_email(email)
            admins = await users.count_with_role("admin")
            if admins > 0:
                if existing is None or not existing.is_admin:
                    return BootstrapResult(
                        "refused",
                        None,
                        "An administrator already exists. Add more admins from the admin console.",
                    )
                if token is None or not existing.must_change_password:
                    return BootstrapResult(
                        "already_admin", existing.id, "This account is already an administrator."
                    )
                latest = await tokens.latest(existing.id, "admin_bootstrap")
                if latest is not None and latest[0].state(now) == "usable":
                    return BootstrapResult(
                        "already_admin",
                        existing.id,
                        "A bootstrap token is already pending for this administrator.",
                        latest[0].expires_at,
                    )
                outcome: Outcome = "reissued"
                user_id = existing.id
                await users.set_password(user_id, self._passwords.hash(secret), must_change=True)
            elif existing is not None:
                outcome = "promoted"
                user_id = existing.id
                await users.set_password(
                    user_id, self._passwords.hash(secret), must_change=token is not None
                )
                await users.set_roles(user_id, existing.roles | {"admin", "user"}, granted_by=None)
                await users.mark_verified(user_id, now)
            else:
                outcome = "created"
                created = await users.create(
                    email=email,
                    password_hash=self._passwords.hash(secret),
                    display_name=None,
                    roles=frozenset({"admin", "user"}),
                    verified_at=now,
                    must_change_password=token is not None,
                )
                user_id = created.id
            expires_at: datetime | None = None
            if token is not None:
                expires_at = now + self._token_ttl
                await tokens.invalidate(user_id, "admin_bootstrap", now)
                await tokens.add(
                    purpose="admin_bootstrap",
                    user_id=user_id,
                    token_hash=self._hasher.hash(token),
                    expires_at=expires_at,
                )
            uow.collect(
                DomainEvent(
                    "auth.admin.bootstrapped",
                    {"user_id": user_id, "mode": "token" if token else "password"},
                    user_id=user_id,
                )
            )
            await uow.commit()
        messages = {
            "created": "Administrator created.",
            "promoted": "Existing account promoted to administrator.",
            "reissued": "A new bootstrap token was issued.",
        }
        return BootstrapResult(outcome, user_id, messages[outcome], expires_at)
