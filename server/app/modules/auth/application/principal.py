from __future__ import annotations

import time
from collections.abc import Callable, Iterable
from dataclasses import dataclass

from app.core.clock import Clock, utcnow
from app.core.ports import UowFactory
from app.core.security.jwt import JwtCodec, TokenInvalid
from app.core.security.principal import AuthenticationFailed, Principal
from app.modules.auth.application.ports import SESSION_REPO
from app.modules.users.api import USER_REPO

PermissionsFor = Callable[[Iterable[str]], frozenset[str]]


@dataclass(frozen=True, slots=True)
class _State:
    loaded_at: float
    principal: Principal | None
    perm_version: int


class SessionPrincipalResolver:
    """Access tokens are short-lived, but signing out, password changes, suspensions and role
    changes must take effect at once, so every request also checks the session and the account.
    A two-second cache keeps that to one lookup per burst."""

    def __init__(
        self,
        *,
        uow: UowFactory,
        jwt: JwtCodec,
        permissions_for: PermissionsFor,
        require_verification: Callable[[], bool],
        cache_ttl_s: float = 2.0,
        clock: Clock = utcnow,
    ) -> None:
        self._uow = uow
        self._jwt = jwt
        self._permissions_for = permissions_for
        self._require_verification = require_verification
        self._ttl = cache_ttl_s
        self._clock = clock
        self._cache: dict[str, _State] = {}

    def invalidate(self, session_ids: Iterable[str]) -> None:
        for session_id in session_ids:
            self._cache.pop(session_id, None)

    def invalidate_all(self) -> None:
        self._cache.clear()

    def subject_hint(self, token: str) -> str | None:
        return self._jwt.unverified_subject(token)

    async def resolve(self, token: str) -> Principal:
        try:
            claims = self._jwt.decode_access(token)
        except TokenInvalid as error:
            raise AuthenticationFailed(
                "expired" if error.reason == "expired" else "invalid"
            ) from error
        state = self._cache.get(claims.session_id)
        now = time.monotonic()
        if state is None or now - state.loaded_at > self._ttl:
            state = await self._load(claims.session_id, claims.user_id, now)
        if state.principal is None or state.principal.user_id != claims.user_id:
            raise AuthenticationFailed("revoked")
        return state.principal

    async def _load(self, session_id: str, user_id: str, now: float) -> _State:
        async with self._uow() as uow:
            session = await uow.repo(SESSION_REPO).get(session_id)
            user = await uow.repo(USER_REPO).by_id(user_id)
        principal: Principal | None = None
        version = 0
        if (
            session is not None
            and session.user_id == user_id
            and session.active(self._clock())
            and user is not None
            and user.status == "active"
        ):
            version = user.perm_version
            principal = Principal(
                user_id=user.id,
                session_id=session.id,
                roles=user.roles,
                permissions=self._permissions_for(user.roles),
                verified=user.verified or not self._require_verification(),
                must_change_password=user.must_change_password,
            )
        state = _State(now, principal, version)
        if len(self._cache) > 50_000:
            self._cache.clear()
        self._cache[session_id] = state
        return state


class JwtStepUpVerifier:
    """Step-up tokens are bound to the user and the session that re-entered the password."""

    def __init__(self, jwt: JwtCodec) -> None:
        self._jwt = jwt

    async def verify(self, principal: Principal, token: str) -> bool:
        try:
            subject, session_id = self._jwt.decode_step_up(token)
        except TokenInvalid:
            return False
        return subject == principal.user_id and session_id == principal.session_id
