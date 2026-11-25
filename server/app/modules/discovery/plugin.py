from __future__ import annotations

from app.core.plugins import Module, ModuleInfo, RegistrationContext
from app.core.plugins.module import CapabilityContext, ModuleCapabilities
from app.modules.discovery.adapters.outbound.sources import (
    GreenhouseRssSource,
    LeverFeedSource,
    RemotiveSource,
)
from app.modules.discovery.api import CAPABILITIES


class DiscoveryModule(Module):
    info = ModuleInfo(
        id="discovery",
        name="Job discovery",
        version="0.1.0",
        description="Saved searches, external job sources and watchlist.",
        requires=("users", "auth", "audit"),
        optional=("job_assistant",),
        api_prefix="discovery",
        table_prefix="disc_",
    )

    def register_models(self) -> None:
        import app.modules.discovery.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import UOW
        from app.modules.discovery.adapters.inbound.http import build_router
        from app.modules.discovery.adapters.outbound.repository import SqlDiscoveryRepository
        from app.modules.discovery.api import DISCOVERY_REPO, DISCOVERY_SERVICE
        from app.modules.discovery.application.ports import JobSourcePort
        from app.modules.discovery.application.service import DiscoveryService

        sources: dict[str, JobSourcePort] = {
            RemotiveSource.source_id: RemotiveSource(),
            GreenhouseRssSource.source_id: GreenhouseRssSource(),
            LeverFeedSource.source_id: LeverFeedSource(),
        }
        ctx.repositories.register(DISCOVERY_REPO, SqlDiscoveryRepository)
        ctx.provide(
            DISCOVERY_SERVICE,
            lambda c: DiscoveryService(c.resolve(UOW), sources),
        )
        ctx.add_router(build_router())

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        del ctx
        return ModuleCapabilities(features={}, capabilities=CAPABILITIES)


MODULE = DiscoveryModule()
