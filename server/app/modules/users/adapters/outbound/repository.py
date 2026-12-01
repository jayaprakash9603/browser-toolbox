from __future__ import annotations

from collections.abc import Mapping
from datetime import datetime
from typing import Any

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ports import StaleVersion
from app.core.query import CollectionQuery, CursorCodec, Filter, Op, PageResult
from app.core.query.sql import SqlBinding, paginate
from app.modules.users.adapters.outbound.models import UserRoleRow, UserRow, UserSettingRow
from app.modules.users.api import USERS_RESOURCE
from app.modules.users.domain.users import EmailTaken, User, UserStatus

BINDING = SqlBinding(
    USERS_RESOURCE,
    {
        "id": UserRow.id,
        "email": UserRow.email,
        "status": UserRow.status,
        "created_at": UserRow.created_at,
        "last_login_at": UserRow.last_login_at,
    },
    search=lambda q: or_(
        UserRow.email.like(f"%{_escape(q)}%", escape="\\"),
        UserRow.display_name.like(f"%{_escape(q)}%", escape="\\"),
    ),
)


def _escape(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _user(row: UserRow, roles: frozenset[str]) -> User:
    return User(
        id=row.id,
        email=row.email,
        display_name=row.display_name,
        password_hash=row.password_hash,
        status=row.status,  # type: ignore[arg-type]
        roles=roles,
        email_verified_at=row.email_verified_at,
        must_change_password=row.must_change_password,
        failed_login_count=row.failed_login_count,
        locked_until=row.locked_until,
        last_login_at=row.last_login_at,
        perm_version=row.perm_version,
        created_at=row.created_at,
        updated_at=row.updated_at,
        avatar_url=row.avatar_url,
        google_picture_url=row.google_picture_url,
    )


class SqlUserRepository:
    def __init__(self, session: AsyncSession, cursors: CursorCodec) -> None:
        self._session = session
        self._cursors = cursors

    async def _roles(self, user_ids: list[str]) -> dict[str, frozenset[str]]:
        if not user_ids:
            return {}
        rows = await self._session.execute(
            select(UserRoleRow.user_id, UserRoleRow.role).where(UserRoleRow.user_id.in_(user_ids))
        )
        grouped: dict[str, set[str]] = {}
        for user_id, role in rows:
            grouped.setdefault(user_id, set()).add(role)
        return {key: frozenset(value) for key, value in grouped.items()}

    async def _one(self, row: UserRow | None) -> User | None:
        if row is None:
            return None
        roles = await self._roles([row.id])
        return _user(row, roles.get(row.id, frozenset()))

    async def by_id(self, user_id: str) -> User | None:
        row = await self._session.get(UserRow, user_id)
        return await self._one(row if row is not None and row.deleted_at is None else None)

    async def by_email(self, email: str) -> User | None:
        row = (
            await self._session.execute(
                select(UserRow).where(UserRow.email == email, UserRow.deleted_at.is_(None))
            )
        ).scalar_one_or_none()
        return await self._one(row)

    async def create(
        self,
        *,
        email: str,
        password_hash: str | None,
        display_name: str | None,
        roles: frozenset[str],
        verified_at: datetime | None,
        must_change_password: bool,
    ) -> User:
        row = UserRow(
            email=email,
            password_hash=password_hash,
            display_name=display_name,
            email_verified_at=verified_at,
            must_change_password=must_change_password,
        )
        try:
            async with self._session.begin_nested():
                self._session.add(row)
                await self._session.flush()
        except IntegrityError as error:
            raise EmailTaken(email) from error
        self._session.add_all(UserRoleRow(user_id=row.id, role=role) for role in sorted(roles))
        await self._session.flush()
        return _user(row, roles)

    async def save_login_state(self, user: User) -> None:
        await self._session.execute(
            update(UserRow)
            .where(UserRow.id == user.id)
            .values(
                failed_login_count=user.failed_login_count,
                locked_until=user.locked_until,
                last_login_at=user.last_login_at,
            )
        )

    async def set_password(self, user_id: str, password_hash: str, *, must_change: bool) -> None:
        await self._session.execute(
            update(UserRow)
            .where(UserRow.id == user_id)
            .values(
                password_hash=password_hash,
                must_change_password=must_change,
                failed_login_count=0,
                locked_until=None,
            )
        )

    async def mark_verified(self, user_id: str, at: datetime) -> None:
        await self._session.execute(
            update(UserRow)
            .where(UserRow.id == user_id, UserRow.email_verified_at.is_(None))
            .values(email_verified_at=at)
        )

    async def set_status(self, user_id: str, status: UserStatus) -> None:
        await self._session.execute(
            update(UserRow)
            .where(UserRow.id == user_id)
            .values(status=status, perm_version=UserRow.perm_version + 1)
        )

    async def set_roles(
        self, user_id: str, roles: frozenset[str], *, granted_by: str | None
    ) -> None:
        await self._session.execute(delete(UserRoleRow).where(UserRoleRow.user_id == user_id))
        self._session.add_all(
            UserRoleRow(user_id=user_id, role=role, granted_by=granted_by) for role in sorted(roles)
        )
        await self._session.execute(
            update(UserRow)
            .where(UserRow.id == user_id)
            .values(perm_version=UserRow.perm_version + 1)
        )
        await self._session.flush()

    async def update_profile(self, user_id: str, *, display_name: str | None) -> None:
        await self._session.execute(
            update(UserRow).where(UserRow.id == user_id).values(display_name=display_name)
        )

    async def set_avatar_fields(
        self,
        user_id: str,
        *,
        avatar_url: str | object | None = ...,
        google_picture_url: str | object | None = ...,
    ) -> None:
        values: dict[str, str | None] = {}
        if avatar_url is not ...:
            values["avatar_url"] = avatar_url  # type: ignore[assignment]
        if google_picture_url is not ...:
            values["google_picture_url"] = google_picture_url  # type: ignore[assignment]
        if not values:
            return
        await self._session.execute(update(UserRow).where(UserRow.id == user_id).values(**values))

    async def count_with_role(self, role: str, *, lock: bool = False) -> int:
        statement = (
            select(UserRoleRow.user_id)
            .join(UserRow, UserRow.id == UserRoleRow.user_id)
            .where(
                UserRoleRow.role == role,
                UserRow.status == "active",
                UserRow.deleted_at.is_(None),
            )
        )
        if lock:
            statement = statement.with_for_update()
        return len(list((await self._session.execute(statement)).scalars()))

    async def list(self, query: CollectionQuery, *, principal: str) -> PageResult[User]:
        statement = select(UserRow).where(UserRow.deleted_at.is_(None))
        remaining: list[Filter] = []
        for item in query.filters:
            if item.field == "role":
                wanted = list(item.value) if item.op in (Op.IN, Op.NIN) else [item.value]
                members = select(UserRoleRow.user_id).where(UserRoleRow.role.in_(wanted))
                statement = statement.where(
                    UserRow.id.not_in(members)
                    if item.op in (Op.NE, Op.NIN)
                    else UserRow.id.in_(members)
                )
            elif item.field == "verified":
                statement = statement.where(
                    UserRow.email_verified_at.is_not(None)
                    if item.value
                    else UserRow.email_verified_at.is_(None)
                )
            else:
                remaining.append(item)
        scoped = CollectionQuery(
            query.resource,
            tuple(remaining),
            query.sort,
            query.limit,
            query.fields,
            query.cursor,
            query.q,
        )
        page = await paginate(
            self._session, statement, BINDING, scoped, principal=principal, cursors=self._cursors
        )
        roles = await self._roles([row.id for row in page.items])
        return PageResult(
            items=[_user(row, roles.get(row.id, frozenset())) for row in page.items],
            limit=page.limit,
            next_cursor=page.next_cursor,
            has_more=page.has_more,
        )

    async def stats(self) -> dict[str, int]:
        rows = await self._session.execute(
            select(UserRow.status, func.count())
            .where(UserRow.deleted_at.is_(None))
            .group_by(UserRow.status)
        )
        by_status = {status: int(count) for status, count in rows}
        verified = await self._session.execute(
            select(func.count()).where(
                UserRow.deleted_at.is_(None), UserRow.email_verified_at.is_not(None)
            )
        )
        return {
            "total": sum(by_status.values()),
            "active": by_status.get("active", 0),
            "suspended": by_status.get("suspended", 0),
            "verified": int(verified.scalar_one()),
            "admins": await self.count_with_role("admin"),
        }

    async def soft_delete(self, user_id: str, at: datetime) -> None:
        await self._session.execute(
            update(UserRow)
            .where(UserRow.id == user_id)
            .values(
                deleted_at=at,
                status="deleted",
                email="deleted+" + UserRow.id + "@invalid",
                password_hash=None,
                display_name=None,
                avatar_url=None,
                google_picture_url=None,
                perm_version=UserRow.perm_version + 1,
            )
        )


class SqlUserSettingsRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def all_for(self, user_id: str) -> tuple[int, dict[str, Mapping[str, Any]]]:
        rows = (
            await self._session.execute(
                select(UserSettingRow).where(UserSettingRow.user_id == user_id)
            )
        ).scalars()
        values: dict[str, Mapping[str, Any]] = {}
        version = 0
        for row in rows:
            values[row.namespace] = dict(row.data)
            version += row.version
        return version, values

    async def save(
        self,
        user_id: str,
        values: Mapping[str, Mapping[str, Any]],
        *,
        expected_version: int | None,
    ) -> int:
        current_version, _ = await self.all_for(user_id)
        if expected_version is not None and expected_version != current_version:
            raise StaleVersion("settings changed; reload and retry")
        for namespace, data in values.items():
            row = await self._session.get(UserSettingRow, (user_id, namespace))
            if row is None:
                self._session.add(
                    UserSettingRow(user_id=user_id, namespace=namespace, data=dict(data))
                )
            else:
                row.data = dict(data)
                row.version += 1
        await self._session.flush()
        version, _ = await self.all_for(user_id)
        return version
