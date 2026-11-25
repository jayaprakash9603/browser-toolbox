from __future__ import annotations

import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

_COMMON = frozenset(
    {
        "password",
        "password1",
        "password123",
        "123456789",
        "1234567890",
        "qwertyuiop",
        "letmein123",
        "iloveyou12",
        "admin12345",
        "welcome123",
        "changeme123",
        "passw0rd123",
    }
)


class Passwords:
    """Argon2id hashing. Verification against a missing hash still burns a full hash so timing
    does not reveal whether an account exists."""

    def __init__(self, *, fast: bool = False) -> None:
        # The fast profile is for tests only; production uses argon2-cffi's RFC 9106 defaults.
        self._hasher = (
            PasswordHasher(time_cost=1, memory_cost=1024, parallelism=1)
            if fast
            else PasswordHasher()
        )
        self._dummy = self._hasher.hash(secrets.token_urlsafe(24))

    def hash(self, password: str) -> str:
        return self._hasher.hash(password)

    def verify(self, stored: str | None, password: str) -> bool:
        try:
            return self._hasher.verify(stored or self._dummy, password) and stored is not None
        except (VerifyMismatchError, VerificationError, InvalidHashError):
            return False

    def needs_rehash(self, stored: str) -> bool:
        try:
            return self._hasher.check_needs_rehash(stored)
        except InvalidHashError:
            return True


def password_problems(password: str, *, min_length: int, email: str | None = None) -> list[str]:
    problems: list[str] = []
    if len(password) < min_length:
        problems.append(f"Use at least {min_length} characters.")
    if len(password) > 256:
        problems.append("Use at most 256 characters.")
    if len(set(password)) < 4:
        problems.append("Use a less repetitive password.")
    lowered = password.lower()
    if lowered in _COMMON:
        problems.append("This password is too common.")
    if email:
        local = email.split("@", 1)[0].lower()
        if len(local) >= 4 and local in lowered:
            problems.append("Do not include your email address.")
    return problems
