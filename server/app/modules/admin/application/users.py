from __future__ import annotations

from dataclasses import dataclass

from app.core.clock import Clock, utcnow
from app.core.events.model import DomainEvent
from app.core.ports import NotFound, UowFactory
from app.core.query import CollectionQuery, PageResult
from app.modules.audit.api import AuditLog, AuditRecord
from app.modules.auth.api import AuthAdmin
from app.modules.users.api import ROLES, USER_REPO, EmailTaken, User, UserStatus


class LastAdmin(Exception):
    """The change would leave the deployment without an active administrator."""


class InvalidChange(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class Actor:
    user_id: str
    ip_fingerprint: str | None = None


class AdminUsers:
    """User management for administrators. Every change is audited and can never remove the
    last active administrator."""

    def __init__(
        self, *, uow: UowFactory, auth: AuthAdmin, audit: AuditLog, clock: Clock = utcnow
    ) -> None:
        self._uow = uow
        self._auth = auth
        self._audit = audit
        self._clock = clock

    async def _record(
        self,
        action: str,
        actor: Actor,
        target: str | None,
        *,
        outcome: str = "success",
        changed: tuple[str, ...] = (),
        metadata: dict[str, object] | None = None,
    ) -> None:
        await self._audit.record(
            AuditRecord(
                action=action,
                actor_id=actor.user_id,
                actor_type="admin",
                target_type="user" if target else None,
                target_id=target,
                outcome=outcome,  # type: ignore[arg-type]
                changed_keys=changed,
                metadata=metadata or {},
                ip_fingerprint=actor.ip_fingerprint,
            )
        )

    async def list(self, query: CollectionQuery, *, principal: str) -> PageResult[User]:
        async with self._uow() as uow:
            return await uow.repo(USER_REPO).list(query, principal=principal)

    async def stats(self) -> dict[str, int]:
        async with self._uow() as uow:
            return await uow.repo(USER_REPO).stats()

    async def get(self, user_id: str) -> User:
        async with self._uow() as uow:
            user = await uow.repo(USER_REPO).by_id(user_id)
        if user is None:
            raise NotFound("user")
        return user

    async def update(
        self,
        actor: Actor,
        user_id: str,
        *,
        roles: frozenset[str] | None = None,
        status: UserStatus | None = None,
    ) -> User:
        if roles is not None and not roles <= set(ROLES):
            raise InvalidChange(f"unknown role(s): {', '.join(sorted(roles - set(ROLES)))}")
        if status is not None and status not in ("active", "suspended"):
            raise InvalidChange("status must be active or suspended")
        changed: list[str] = []
        async with self._uow() as uow:
            users = uow.repo(USER_REPO)
            user = await users.by_id(user_id)
            if user is None:
                raise NotFound("user")
            loses_admin = user.is_admin and (
                (roles is not None and "admin" not in roles)
                or (status is not None and status != "active")
            )
            denied = loses_admin and await users.count_with_role("admin", lock=True) <= 1
            if not denied:
                if roles is not None and roles | {"user"} != user.roles:
                    await users.set_roles(user_id, roles | {"user"}, granted_by=actor.user_id)
                    changed.append("roles")
                if status is not None and status != user.status:
                    await users.set_status(user_id, status)
                    changed.append("status")
                uow.collect(
                    DomainEvent(
                        "admin.user.updated",
                        {"user_id": user_id, "changed": changed},
                        user_id=user_id,
                    )
                )
                await uow.commit()
                user = await users.by_id(user_id) or user
        # Audit writes run after the transaction closes: SQLite has a single write lock.
        if denied:
            await self._record("admin.user.update", actor, user_id, outcome="denied")
            raise LastAdmin()
        if "status" in changed and status == "suspended":
            await self._auth.revoke_all(user_id, keep=None, reason="suspended")
        await self._record("admin.user.update", actor, user_id, changed=tuple(changed))
        return user

    async def revoke_sessions(self, actor: Actor, user_id: str) -> int:
        await self.get(user_id)
        count = await self._auth.revoke_all(user_id, keep=None, reason="admin_revoked")
        await self._record(
            "admin.user.revoke_sessions", actor, user_id, metadata={"revoked": count}
        )
        return count

    async def send_reset(self, actor: Actor, user_id: str) -> bool:
        sent = await self._auth.send_password_reset(user_id)
        await self._record(
            "admin.user.password_reset", actor, user_id, outcome="success" if sent else "failed"
        )
        return sent

    async def invite(self, actor: Actor, email: str, roles: frozenset[str]) -> str:
        if not roles <= set(ROLES):
            raise InvalidChange("unknown role")
        try:
            user_id = await self._auth.invite(email, roles=roles, invited_by=actor.user_id)
        except EmailTaken:
            await self._record("admin.user.invite", actor, None, outcome="failed")
            raise
        await self._record(
            "admin.user.invite",
            actor,
            user_id,
            changed=("roles",),
            metadata={"roles": sorted(roles)},
        )
        return user_id

    async def delete(self, actor: Actor, user_id: str) -> None:
        async with self._uow() as uow:
            users = uow.repo(USER_REPO)
            user = await users.by_id(user_id)
            if user is None:
                raise NotFound("user")
            denied = user.is_admin and await users.count_with_role("admin", lock=True) <= 1
            if not denied:
                await users.soft_delete(user_id, self._clock())
                uow.collect(
                    DomainEvent("users.user.deleted", {"user_id": user_id}, user_id=user_id)
                )
                await uow.commit()
        if denied:
            await self._record("admin.user.delete", actor, user_id, outcome="denied")
            raise LastAdmin()
        await self._auth.revoke_all(user_id, keep=None, reason="deleted")
        await self._record("admin.user.delete", actor, user_id)
