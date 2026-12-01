from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from app.core.clock import Clock, utcnow
from app.core.events.model import DomainEvent
from app.core.ports import UnitOfWork, UowFactory
from app.core.security.jwt import JwtCodec, TokenInvalid
from app.core.security.passwords import Passwords, password_problems
from app.core.security.tokens import TokenHasher, new_token
from app.modules.auth.application.ports import (
    IDENTITY_REPO,
    REFRESH_REPO,
    SESSION_REPO,
    TOKEN_REPO,
    IdentityProvider,
    Links,
    SecurityMailer,
)
from app.modules.auth.domain.tokens import Purpose, SessionRecord, refresh_decision
from app.modules.users.api import USER_REPO, EmailTaken, User, mask_email, normalize_email


class AuthError(Exception):
    pass


class RegistrationClosed(AuthError):
    pass


class PasswordRejected(AuthError):
    def __init__(self, problems: list[str]) -> None:
        super().__init__("; ".join(problems))
        self.problems = problems


class InvalidCredentials(AuthError):
    pass


class AccountSuspended(AuthError):
    pass


class Throttled(AuthError):
    def __init__(self, retry_after_s: int) -> None:
        super().__init__(f"retry after {retry_after_s}s")
        self.retry_after_s = retry_after_s


class TokenRejected(AuthError):
    def __init__(self, reason: Literal["invalid", "expired", "used"]) -> None:
        super().__init__(reason)
        self.reason = reason


class RefreshRejected(AuthError):
    def __init__(self, *, reuse: bool) -> None:
        super().__init__("refresh token reuse" if reuse else "refresh token rejected")
        self.reuse = reuse


class SignInUnavailable(AuthError):
    pass


class IdentityRejected(AuthError):
    pass


@dataclass(frozen=True, slots=True)
class AuthPolicy:
    registration_enabled: bool = True
    require_verification: bool = True
    password_min_length: int = 10
    session_ttl: timedelta = timedelta(hours=24)
    remember_ttl: timedelta = timedelta(days=30)
    reset_ttl: timedelta = timedelta(minutes=30)
    verify_ttl: timedelta = timedelta(hours=48)
    invitation_ttl: timedelta = timedelta(days=7)
    resets_per_hour: int = 3
    verifications_per_hour: int = 3
    step_up_ttl_s: int = 300


@dataclass(frozen=True, slots=True)
class IssuedSession:
    user: User
    session_id: str
    access_token: str
    access_expires_at: datetime
    refresh_token: str
    refresh_expires_at: datetime


RESET_PURPOSES: tuple[Purpose, ...] = ("password_reset", "invitation")


class AuthService:
    """Account security flows. Every response that could reveal whether an email is registered is
    uniform; the caller only learns more after proving control of the account."""

    def __init__(
        self,
        *,
        uow: UowFactory,
        passwords: Passwords,
        hasher: TokenHasher,
        jwt: JwtCodec,
        mailer: SecurityMailer,
        links: Links,
        policy: Callable[[], AuthPolicy],
        identity: IdentityProvider | None = None,
        on_revoke: Callable[[Iterable[str]], None] | None = None,
        clock: Clock = utcnow,
    ) -> None:
        self._uow = uow
        self._passwords = passwords
        self._hasher = hasher
        self._jwt = jwt
        self._mailer = mailer
        self._links = links
        self._policy = policy
        self._identity = identity
        self._on_revoke = on_revoke
        self._clock = clock

    @property
    def policy(self) -> AuthPolicy:
        """Read on every use: registration and verification can change at runtime."""
        return self._policy()

    @property
    def google_enabled(self) -> bool:
        return self._identity is not None

    def _revoked(self, session_ids: Iterable[str]) -> None:
        ids = list(session_ids)
        if ids and self._on_revoke is not None:
            self._on_revoke(ids)

    def _check_password(self, password: str, email: str) -> None:
        problems = password_problems(
            password, min_length=self.policy.password_min_length, email=email
        )
        if problems:
            raise PasswordRejected(problems)

    def _access(self, user: User, session_id: str) -> tuple[str, datetime]:
        return self._jwt.issue_access(
            user_id=user.id,
            session_id=session_id,
            roles=tuple(sorted(user.roles)),
            verified=user.verified or not self.policy.require_verification,
            must_change_password=user.must_change_password,
            perm_version=user.perm_version,
        )

    async def _issue(
        self,
        uow: UnitOfWork,
        user: User,
        *,
        remember: bool,
        ip_fingerprint: str | None,
        user_agent: str | None,
        now: datetime,
    ) -> IssuedSession:
        ttl = self.policy.remember_ttl if remember else self.policy.session_ttl
        session = await uow.repo(SESSION_REPO).create(
            user_id=user.id,
            remember=remember,
            expires_at=now + ttl,
            ip_fingerprint=ip_fingerprint,
            user_agent=(user_agent or "")[:200] or None,
        )
        raw = new_token()
        await uow.repo(REFRESH_REPO).add(
            session_id=session.id,
            token_hash=self._hasher.hash(raw),
            parent_id=None,
            expires_at=session.expires_at,
        )
        access, access_expires = self._access(user, session.id)
        uow.collect(
            DomainEvent("auth.session.created", {"session_id": session.id}, user_id=user.id)
        )
        return IssuedSession(user, session.id, access, access_expires, raw, session.expires_at)

    # Registration and verification

    async def register(self, email: str, password: str, display_name: str | None) -> None:
        if not self.policy.registration_enabled:
            raise RegistrationClosed()
        email = normalize_email(email)
        self._check_password(password, email)
        password_hash = self._passwords.hash(password)
        now = self._clock()
        link: str | None = None
        exists = False
        async with self._uow() as uow:
            users = uow.repo(USER_REPO)
            existing = await users.by_email(email)
            if existing is not None:
                exists = existing.status == "active"
            else:
                try:
                    user = await users.create(
                        email=email,
                        password_hash=password_hash,
                        display_name=display_name,
                        roles=frozenset({"user"}),
                        verified_at=None if self.policy.require_verification else now,
                        must_change_password=False,
                    )
                except EmailTaken:
                    exists = True
                else:
                    if self.policy.require_verification:
                        raw = new_token()
                        await uow.repo(TOKEN_REPO).add(
                            purpose="email_verify",
                            user_id=user.id,
                            token_hash=self._hasher.hash(raw),
                            expires_at=now + self.policy.verify_ttl,
                        )
                        link = self._links.verify(raw)
                    uow.collect(
                        DomainEvent("auth.user.registered", {"user_id": user.id}, user_id=user.id)
                    )
                    await uow.commit()
        if exists:
            await self._mailer.account_exists(email)
        elif link is not None:
            await self._mailer.verification(email, link)

    async def verify_email(self, raw_token: str) -> None:
        now = self._clock()
        async with self._uow() as uow:
            tokens = uow.repo(TOKEN_REPO)
            token = await tokens.by_hash("email_verify", self._hasher.hash(raw_token))
            if token is None:
                raise TokenRejected("invalid")
            state = token.state(now)
            if state != "usable":
                raise TokenRejected(state)
            if not await tokens.consume(token.id, now):
                raise TokenRejected("used")
            await uow.repo(USER_REPO).mark_verified(token.user_id, now)
            uow.collect(
                DomainEvent("auth.user.verified", {"user_id": token.user_id}, user_id=token.user_id)
            )
            await uow.commit()

    async def resend_verification(self, user_id: str) -> None:
        now = self._clock()
        async with self._uow() as uow:
            user = await uow.repo(USER_REPO).by_id(user_id)
            if user is None or user.verified:
                return
            tokens = uow.repo(TOKEN_REPO)
            recent = await tokens.count_since(user.id, "email_verify", now - timedelta(hours=1))
            if recent >= self.policy.verifications_per_hour:
                raise Throttled(3600)
            await tokens.invalidate(user.id, "email_verify", now)
            raw = new_token()
            await tokens.add(
                purpose="email_verify",
                user_id=user.id,
                token_hash=self._hasher.hash(raw),
                expires_at=now + self.policy.verify_ttl,
            )
            await uow.commit()
        await self._mailer.verification(user.email, self._links.verify(raw))

    # Sign in, refresh, sign out

    async def login(
        self,
        email: str,
        password: str,
        *,
        remember: bool,
        ip_fingerprint: str | None,
        user_agent: str | None,
    ) -> IssuedSession:
        email = normalize_email(email)
        now = self._clock()
        async with self._uow() as uow:
            users = uow.repo(USER_REPO)
            user = await users.by_email(email)
            if user is not None and user.locked(now):
                self._passwords.verify(None, password)
                remaining = user.locked_until - now if user.locked_until else timedelta(0)
                raise Throttled(max(1, int(remaining.total_seconds())))
            valid = self._passwords.verify(user.password_hash if user else None, password)
            if user is None or not valid:
                if user is not None:
                    await users.save_login_state(user.after_failed_login(now))
                    await uow.commit()
                raise InvalidCredentials()
            if user.status == "suspended":
                raise AccountSuspended()
            if user.status != "active":
                raise InvalidCredentials()
            if user.must_change_password:
                await self._redeem_bootstrap(uow, user, password, now)
            if user.password_hash and self._passwords.needs_rehash(user.password_hash):
                await users.set_password(
                    user.id,
                    self._passwords.hash(password),
                    must_change=user.must_change_password,
                )
            issued = await self._issue(
                uow,
                user,
                remember=remember,
                ip_fingerprint=ip_fingerprint,
                user_agent=user_agent,
                now=now,
            )
            await users.save_login_state(user.after_login(now))
            await uow.commit()
        return issued

    async def _redeem_bootstrap(
        self, uow: UnitOfWork, user: User, password: str, now: datetime
    ) -> None:
        """A one-time bootstrap token works as a password exactly once, before it expires."""
        tokens = uow.repo(TOKEN_REPO)
        latest = await tokens.latest(user.id, "admin_bootstrap")
        if latest is None:
            return
        record, stored_hash = latest
        if not self._hasher.matches(password, stored_hash):
            return
        if record.state(now) != "usable" or not await tokens.consume(record.id, now):
            raise InvalidCredentials()

    async def refresh(self, raw_token: str) -> IssuedSession:
        now = self._clock()
        async with self._uow() as uow:
            refresh_tokens = uow.repo(REFRESH_REPO)
            sessions = uow.repo(SESSION_REPO)
            record = await refresh_tokens.by_hash(self._hasher.hash(raw_token))
            if record is None:
                raise RefreshRejected(reuse=False)
            session = await sessions.get(record.session_id)
            decision = refresh_decision(record, session, now)
            if decision == "rotate" and not await refresh_tokens.mark_used(record.id, now):
                decision = "reuse"
            if decision == "reuse":
                await self._revoke_family(uow, record.session_id, session, now)
                await uow.commit()
                self._revoked([record.session_id])
                raise RefreshRejected(reuse=True)
            if decision != "rotate" or session is None:
                raise RefreshRejected(reuse=False)
            user = await uow.repo(USER_REPO).by_id(session.user_id)
            if user is None or user.status != "active":
                await sessions.revoke(session.id, at=now, reason="account_inactive")
                await uow.commit()
                self._revoked([session.id])
                raise RefreshRejected(reuse=False)
            raw = new_token()
            await refresh_tokens.add(
                session_id=session.id,
                token_hash=self._hasher.hash(raw),
                parent_id=record.id,
                expires_at=session.expires_at,
            )
            await sessions.touch(session.id, now)
            await uow.commit()
        access, access_expires = self._access(user, session.id)
        return IssuedSession(user, session.id, access, access_expires, raw, session.expires_at)

    async def _revoke_family(
        self, uow: UnitOfWork, session_id: str, session: SessionRecord | None, now: datetime
    ) -> None:
        await uow.repo(SESSION_REPO).revoke(session_id, at=now, reason="refresh_reuse")
        await uow.repo(REFRESH_REPO).revoke_sessions([session_id], now)
        uow.collect(
            DomainEvent(
                "auth.session.reuse_detected",
                {"session_id": session_id},
                user_id=session.user_id if session else None,
            )
        )

    async def logout(
        self, session_id: str | None = None, *, refresh_token: str | None = None
    ) -> None:
        now = self._clock()
        async with self._uow() as uow:
            if session_id is None and refresh_token:
                record = await uow.repo(REFRESH_REPO).by_hash(self._hasher.hash(refresh_token))
                session_id = record.session_id if record else None
            if session_id is None:
                return
            await uow.repo(SESSION_REPO).revoke(session_id, at=now, reason="logout")
            await uow.repo(REFRESH_REPO).revoke_sessions([session_id], now)
            await uow.commit()
        self._revoked([session_id])

    async def sessions(self, user_id: str) -> list[SessionRecord]:
        async with self._uow() as uow:
            return await uow.repo(SESSION_REPO).list_active(user_id, self._clock())

    async def revoke_session(self, user_id: str, session_id: str) -> bool:
        now = self._clock()
        async with self._uow() as uow:
            sessions = uow.repo(SESSION_REPO)
            session = await sessions.get(session_id)
            if session is None or session.user_id != user_id or not session.active(now):
                return False
            await sessions.revoke(session_id, at=now, reason="user_revoked")
            await uow.repo(REFRESH_REPO).revoke_sessions([session_id], now)
            await uow.commit()
        self._revoked([session_id])
        return True

    async def revoke_all(self, user_id: str, *, keep: str | None, reason: str) -> int:
        now = self._clock()
        async with self._uow() as uow:
            revoked = await uow.repo(SESSION_REPO).revoke_all(
                user_id, at=now, reason=reason, keep=keep
            )
            await uow.repo(REFRESH_REPO).revoke_sessions(revoked, now)
            await uow.commit()
        self._revoked(revoked)
        return len(revoked)

    # Password reset and change

    async def forgot_password(self, email: str) -> None:
        email = normalize_email(email)
        now = self._clock()
        async with self._uow() as uow:
            user = await uow.repo(USER_REPO).by_email(email)
            if user is None or user.status != "active":
                return
            tokens = uow.repo(TOKEN_REPO)
            recent = await tokens.count_since(user.id, "password_reset", now - timedelta(hours=1))
            if recent >= self.policy.resets_per_hour:
                return
            await tokens.invalidate(user.id, "password_reset", now)
            raw = new_token()
            await tokens.add(
                purpose="password_reset",
                user_id=user.id,
                token_hash=self._hasher.hash(raw),
                expires_at=now + self.policy.reset_ttl,
            )
            uow.collect(
                DomainEvent("auth.password.reset_requested", {"user_id": user.id}, user_id=user.id)
            )
            await uow.commit()
        await self._mailer.password_reset(user.email, self._links.reset(raw))

    async def _reset_token(
        self, uow: UnitOfWork, raw_token: str, now: datetime
    ) -> tuple[str, str, Purpose]:
        tokens = uow.repo(TOKEN_REPO)
        digest = self._hasher.hash(raw_token)
        for purpose in RESET_PURPOSES:
            token = await tokens.by_hash(purpose, digest)
            if token is None:
                continue
            state = token.state(now)
            if state != "usable":
                raise TokenRejected(state)
            return token.id, token.user_id, purpose
        raise TokenRejected("invalid")

    async def validate_reset(self, raw_token: str) -> str:
        now = self._clock()
        async with self._uow() as uow:
            _, user_id, _ = await self._reset_token(uow, raw_token, now)
            user = await uow.repo(USER_REPO).by_id(user_id)
        if user is None or user.status != "active":
            raise TokenRejected("invalid")
        return mask_email(user.email)

    async def reset_password(
        self, raw_token: str, new_password: str, *, sign_out_everywhere: bool = True
    ) -> None:
        now = self._clock()
        async with self._uow() as uow:
            token_id, user_id, purpose = await self._reset_token(uow, raw_token, now)
            users = uow.repo(USER_REPO)
            user = await users.by_id(user_id)
            if user is None or user.status != "active":
                raise TokenRejected("invalid")
            self._check_password(new_password, user.email)
            tokens = uow.repo(TOKEN_REPO)
            if not await tokens.consume(token_id, now):
                raise TokenRejected("used")
            await users.set_password(user.id, self._passwords.hash(new_password), must_change=False)
            if purpose == "invitation":
                await users.mark_verified(user.id, now)
            for kind in RESET_PURPOSES:
                await tokens.invalidate(user.id, kind, now)
            revoked: list[str] = []
            if sign_out_everywhere:
                revoked = await uow.repo(SESSION_REPO).revoke_all(
                    user.id, at=now, reason="password_reset"
                )
                await uow.repo(REFRESH_REPO).revoke_sessions(revoked, now)
            uow.collect(DomainEvent("auth.password.reset", {"user_id": user.id}, user_id=user.id))
            await uow.commit()
        self._revoked(revoked)
        await self._mailer.password_changed(user.email)

    async def change_password(
        self,
        user_id: str,
        session_id: str,
        current: str,
        new: str,
        *,
        sign_out_others: bool = True,
    ) -> None:
        now = self._clock()
        async with self._uow() as uow:
            users = uow.repo(USER_REPO)
            user = await users.by_id(user_id)
            if user is None or not self._passwords.verify(user.password_hash, current):
                raise InvalidCredentials()
            if current == new:
                raise PasswordRejected(["choose a password you have not used here"])
            self._check_password(new, user.email)
            await users.set_password(user.id, self._passwords.hash(new), must_change=False)
            tokens = uow.repo(TOKEN_REPO)
            await tokens.invalidate(user.id, "admin_bootstrap", now)
            await tokens.invalidate(user.id, "password_reset", now)
            revoked: list[str] = []
            if sign_out_others:
                revoked = await uow.repo(SESSION_REPO).revoke_all(
                    user.id, at=now, reason="password_changed", keep=session_id
                )
                await uow.repo(REFRESH_REPO).revoke_sessions(revoked, now)
            uow.collect(DomainEvent("auth.password.changed", {"user_id": user.id}, user_id=user.id))
            await uow.commit()
        self._revoked([*revoked, session_id])
        await self._mailer.password_changed(user.email)

    async def step_up(self, user_id: str, session_id: str, password: str) -> tuple[str, datetime]:
        async with self._uow() as uow:
            user = await uow.repo(USER_REPO).by_id(user_id)
        if user is None or not self._passwords.verify(user.password_hash, password):
            raise InvalidCredentials()
        return self._jwt.issue_step_up(
            user_id=user_id, session_id=session_id, ttl_s=self.policy.step_up_ttl_s
        )

    # Google sign-in

    async def oauth_login(
        self,
        *,
        code: str,
        code_verifier: str,
        redirect_uri: str,
        remember: bool,
        ip_fingerprint: str | None,
        user_agent: str | None,
    ) -> IssuedSession:
        if self._identity is None:
            raise SignInUnavailable()
        identity = await self._identity.exchange(
            code=code, code_verifier=code_verifier, redirect_uri=redirect_uri
        )
        if not identity.email_verified:
            raise IdentityRejected("the provider has not verified this email")
        now = self._clock()
        email = normalize_email(identity.email)
        async with self._uow() as uow:
            links = uow.repo(IDENTITY_REPO)
            users = uow.repo(USER_REPO)
            linked = await links.find(identity.provider, identity.subject)
            user = await users.by_id(linked) if linked else None
            if user is None:
                user = await users.by_email(email)
                if user is None:
                    if not self.policy.registration_enabled:
                        raise RegistrationClosed()
                    user = await users.create(
                        email=email,
                        password_hash=None,
                        display_name=identity.name,
                        roles=frozenset({"user"}),
                        verified_at=now,
                        must_change_password=False,
                    )
                    uow.collect(
                        DomainEvent("auth.user.registered", {"user_id": user.id}, user_id=user.id)
                    )
                elif not user.verified:
                    await users.mark_verified(user.id, now)
                    user = await users.by_id(user.id) or user
                await links.link(identity.provider, identity.subject, user.id)
            if user.status == "suspended":
                raise AccountSuspended()
            if user.status != "active":
                raise InvalidCredentials()
            if identity.picture and not user.google_picture_url:
                await users.set_avatar_fields(user.id, google_picture_url=identity.picture)
                user = await users.by_id(user.id) or user
            issued = await self._issue(
                uow,
                user,
                remember=remember,
                ip_fingerprint=ip_fingerprint,
                user_agent=user_agent,
                now=now,
            )
            await users.save_login_state(user.after_login(now))
            await uow.commit()
        return issued

    async def linked_providers(self, user_id: str) -> list[str]:
        async with self._uow() as uow:
            return await uow.repo(IDENTITY_REPO).providers_for(user_id)

    # Administration (used through the AuthAdmin contract)

    async def send_password_reset(self, user_id: str) -> bool:
        async with self._uow() as uow:
            user = await uow.repo(USER_REPO).by_id(user_id)
        if user is None or user.status != "active":
            return False
        await self.forgot_password(user.email)
        return True

    async def invite(self, email: str, *, roles: frozenset[str], invited_by: str | None) -> str:
        email = normalize_email(email)
        now = self._clock()
        async with self._uow() as uow:
            users = uow.repo(USER_REPO)
            if await users.by_email(email) is not None:
                raise EmailTaken(email)
            user = await users.create(
                email=email,
                password_hash=None,
                display_name=None,
                roles=roles | {"user"},
                verified_at=None,
                must_change_password=False,
            )
            raw = new_token()
            await uow.repo(TOKEN_REPO).add(
                purpose="invitation",
                user_id=user.id,
                token_hash=self._hasher.hash(raw),
                expires_at=now + self.policy.invitation_ttl,
                meta={"invited_by": invited_by} if invited_by else None,
            )
            uow.collect(
                DomainEvent(
                    "auth.user.invited",
                    {"user_id": user.id, "invited_by": invited_by},
                    user_id=user.id,
                )
            )
            await uow.commit()
        await self._mailer.invitation(email, self._links.reset(raw))
        return user.id

    def decode_step_up(self, token: str) -> tuple[str, str] | None:
        try:
            return self._jwt.decode_step_up(token)
        except TokenInvalid:
            return None
