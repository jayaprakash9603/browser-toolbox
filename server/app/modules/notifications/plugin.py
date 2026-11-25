from __future__ import annotations

from app.core.plugins import Module, ModuleInfo, RegistrationContext
from app.core.plugins.module import (
    CapabilityContext,
    Contributions,
    FeatureFlagSpec,
    ModuleCapabilities,
)
from app.modules.notifications.api import CAPABILITIES, FEATURE_KEYS, NOTIFICATIONS_SERVICE
from app.modules.notifications.application.preferences import NotificationsUserSettings
from app.modules.notifications.application.service import NotificationsService


class NotificationsModule(Module):
    info = ModuleInfo(
        id="notifications",
        name="Notifications",
        version="0.1.0",
        description="In-app notifications and delivery preference stubs.",
        requires=("users", "auth"),
        api_prefix="notifications",
        table_prefix="ntf_",
    )
    user_settings_model = NotificationsUserSettings

    def register_models(self) -> None:
        import app.modules.notifications.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import UOW
        from app.modules.notifications.adapters.inbound.http import build_router
        from app.modules.notifications.adapters.outbound.repository import (
            SqlNotificationsRepository,
        )
        from app.modules.notifications.application.ports import NOTIFICATIONS_REPO

        ctx.repositories.register(
            NOTIFICATIONS_REPO, lambda session: SqlNotificationsRepository(session)
        )
        ctx.provide(NOTIFICATIONS_SERVICE, lambda c: NotificationsService(c.resolve(UOW)))
        ctx.add_router(build_router())

    def register_feature_flags(self, flags: Contributions[FeatureFlagSpec]) -> None:
        flags.add(FeatureFlagSpec("in_app", default=True, description="In-app notification feed"))

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        features = {key: bool(ctx.features.get(key, False)) for key in FEATURE_KEYS}
        return ModuleCapabilities(features=features, capabilities=CAPABILITIES)


MODULE = NotificationsModule()
