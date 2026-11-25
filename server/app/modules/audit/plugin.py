from __future__ import annotations

from app.core.plugins import Module, ModuleInfo, RegistrationContext


class AuditModule(Module):
    info = ModuleInfo(
        id="audit",
        name="Audit log",
        version="1.0.0",
        description="Append-only record of sign-ins, admin actions and configuration changes.",
        core=True,
    )

    def register_models(self) -> None:
        import app.modules.audit.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import CURSORS, DATABASE, SCANNER
        from app.modules.audit.adapters.outbound.store import SqlAuditLog
        from app.modules.audit.api import AUDIT

        ctx.provide(
            AUDIT,
            lambda c: SqlAuditLog(c.resolve(DATABASE), c.resolve(CURSORS), c.resolve(SCANNER)),
        )


MODULE = AuditModule()
