from __future__ import annotations

from collections.abc import Mapping

from pydantic import BaseModel

from app.core.plugins import Module, ModuleInfo, RegistrationContext


class UsersModule(Module):
    info = ModuleInfo(
        id="users",
        name="Users",
        version="1.0.0",
        description="Accounts, roles and per-user settings.",
        api_prefix="users",
        extra_api_prefixes=("settings",),
        core=True,
    )

    def register_models(self) -> None:
        import app.modules.users.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import CURSORS, MODULES, UOW
        from app.modules.users.adapters.inbound.http import (
            PROFILES,
            USER_SETTINGS,
            build_settings_router,
            build_users_router,
        )
        from app.modules.users.adapters.outbound.avatar_storage import LocalAvatarStore
        from app.modules.users.adapters.outbound.repository import (
            SqlUserRepository,
            SqlUserSettingsRepository,
        )
        from app.modules.users.api import USER_REPO, USER_SETTINGS_REPO
        from app.modules.users.application.service import ProfileService, UserSettingsService

        cursors = ctx.container.resolve(CURSORS)
        ctx.repositories.register(USER_REPO, lambda session: SqlUserRepository(session, cursors))
        ctx.repositories.register(USER_SETTINGS_REPO, SqlUserSettingsRepository)

        def models() -> Mapping[str, type[BaseModel]]:
            runtime = ctx.container.resolve(MODULES)
            found: dict[str, type[BaseModel]] = {}
            for plugin in runtime.active():
                model = getattr(plugin, "user_settings_model", None)
                if isinstance(model, type) and issubclass(model, BaseModel):
                    found[plugin.info.key] = model
            return found

        ctx.provide(
            PROFILES,
            lambda c: ProfileService(c.resolve(UOW), USER_REPO, avatars=LocalAvatarStore()),
        )
        ctx.provide(
            USER_SETTINGS, lambda c: UserSettingsService(c.resolve(UOW), USER_SETTINGS_REPO, models)
        )
        ctx.add_router(build_users_router())
        ctx.add_router(build_settings_router(), prefix="settings")


MODULE = UsersModule()
