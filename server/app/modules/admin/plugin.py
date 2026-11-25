from __future__ import annotations

from app.core.plugins import Module, ModuleInfo, RegistrationContext
from app.core.plugins.module import CapabilityContext, ModuleCapabilities, PermissionRegistrar


class AdminModule(Module):
    info = ModuleInfo(
        id="admin",
        name="Admin console",
        version="1.0.0",
        description="Users, modules, runtime configuration, feature flags, audit and health.",
        requires=("users", "auth", "audit", "flags"),
        api_prefix="admin",
    )

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import UOW
        from app.modules.admin.adapters.inbound.http import ADMIN_USERS, build_router
        from app.modules.admin.application.users import AdminUsers
        from app.modules.audit.api import AUDIT
        from app.modules.auth.api import AUTH_ADMIN

        ctx.provide(
            ADMIN_USERS,
            lambda c: AdminUsers(
                uow=c.resolve(UOW), auth=c.resolve(AUTH_ADMIN), audit=c.resolve(AUDIT)
            ),
        )
        ctx.add_router(build_router())

    def register_permissions(self, permissions: PermissionRegistrar) -> None:
        from app.modules.admin.adapters.inbound.http import PERMISSION_DESCRIPTIONS

        for name, description in PERMISSION_DESCRIPTIONS.items():
            permissions.define(name, description)

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        return ModuleCapabilities(
            features=dict(ctx.features),
            capabilities=("users", "modules", "runtime_config", "flags", "audit", "health"),
            admin_only=True,
        )


MODULE = AdminModule()
