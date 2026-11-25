from __future__ import annotations

from app.core.plugins import Module, ModuleInfo, RegistrationContext
from app.core.plugins.module import CapabilityContext, ModuleCapabilities
from app.modules.email.adapters.outbound.imap_stub import ImapStubProvider
from app.modules.email.api import CAPABILITIES


class EmailModule(Module):
    info = ModuleInfo(
        id="email",
        name="Email sync",
        version="0.1.0",
        description="Encrypted mailbox credentials and IMAP sync checkpoints.",
        requires=("users", "auth", "audit"),
        optional=("job_assistant",),
        api_prefix="email",
        table_prefix="em_",
    )

    def register_models(self) -> None:
        import app.modules.email.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import KEYRING, UOW
        from app.modules.email.adapters.inbound.http import build_router
        from app.modules.email.adapters.outbound.repository import SqlEmailRepository
        from app.modules.email.api import EMAIL_REPO, EMAIL_SERVICE
        from app.modules.email.application.service import EmailService

        keyring = ctx.container.resolve(KEYRING)
        ctx.repositories.register(EMAIL_REPO, lambda session: SqlEmailRepository(session, keyring))
        provider = ImapStubProvider()
        ctx.provide(EMAIL_SERVICE, lambda c: EmailService(c.resolve(UOW), provider))
        ctx.add_router(build_router())

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        del ctx
        return ModuleCapabilities(features={}, capabilities=CAPABILITIES)


MODULE = EmailModule()
