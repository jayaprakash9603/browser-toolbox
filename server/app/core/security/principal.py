from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Protocol

from app.core.container import ServiceKey

ADMIN_ROLE = "admin"
USER_ROLE = "user"


@dataclass(frozen=True, slots=True)
class Principal:
    user_id: str
    session_id: str
    roles: frozenset[str]
    permissions: frozenset[str]
    verified: bool
    must_change_password: bool = False

    @property
    def is_admin(self) -> bool:
        return ADMIN_ROLE in self.roles

    def can(self, permission: str) -> bool:
        return permission in self.permissions


class AuthenticationFailed(Exception):
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class PrincipalResolver(Protocol):
    async def resolve(self, token: str) -> Principal:
        """Validates an access token and the session behind it, or raises AuthenticationFailed."""
        ...

    def subject_hint(self, token: str) -> str | None:
        """Cheap signature-checked user id (no session lookup), for idempotency scoping."""
        ...


class StepUpVerifier(Protocol):
    async def verify(self, principal: Principal, token: str) -> bool: ...


@dataclass(frozen=True, slots=True)
class PermissionInfo:
    name: str
    owner: str
    description: str
    roles: tuple[str, ...]


class PermissionRegistry:
    """Permissions are declared in code by the module that checks them and granted to roles."""

    def __init__(self) -> None:
        self._info: dict[str, PermissionInfo] = {}
        self._by_role: defaultdict[str, set[str]] = defaultdict(set)

    def define(
        self,
        name: str,
        *,
        owner: str,
        description: str,
        roles: Iterable[str] = (ADMIN_ROLE,),
    ) -> None:
        granted = tuple(roles)
        existing = self._info.get(name)
        if existing is not None and existing.owner != owner:
            raise ValueError(f"permission {name} already defined by {existing.owner}")
        self._info[name] = PermissionInfo(name, owner, description, granted)
        for role in granted:
            self._by_role[role].add(name)

    def permissions_for(self, roles: Iterable[str]) -> frozenset[str]:
        granted: set[str] = set()
        for role in roles:
            granted |= self._by_role.get(role, set())
        return frozenset(granted)

    def all(self) -> list[PermissionInfo]:
        return sorted(self._info.values(), key=lambda info: info.name)


PRINCIPAL_RESOLVER = ServiceKey[PrincipalResolver]("core.principal_resolver")
STEP_UP_VERIFIER = ServiceKey[StepUpVerifier]("core.step_up_verifier")
PERMISSIONS = ServiceKey[PermissionRegistry]("core.permissions")
