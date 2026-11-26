"""Factory assembling all live, optional-API, feed/URL, and browser-assisted adapters."""

from __future__ import annotations

from app.modules.discovery.adapters.outbound.sources.ats_boards import (
    AshbyBoardAdapter,
    GreenhouseBoardAdapter,
    LeverBoardAdapter,
    SmartRecruitersAdapter,
)
from app.modules.discovery.adapters.outbound.sources.base import SourceHttpGateway
from app.modules.discovery.adapters.outbound.sources.browser_assisted import (
    build_browser_assisted_adapters,
)
from app.modules.discovery.adapters.outbound.sources.feeds_and_urls import (
    CompanyCareersAdapter,
    RssFeedAdapter,
    UserUrlAdapter,
)
from app.modules.discovery.adapters.outbound.sources.optional_aggregators import (
    AdzunaAdapter,
    JoobleAdapter,
)
from app.modules.discovery.adapters.outbound.sources.public_apis import (
    ArbeitnowApiAdapter,
    RemotiveApiAdapter,
)
from app.modules.discovery.application.ports import JobSourceAdapter


def build_adapter_registry(
    gateway: SourceHttpGateway,
    *,
    adzuna_app_id: str = "",
    adzuna_app_key: str = "",
    jooble_api_key: str = "",
) -> dict[str, JobSourceAdapter]:
    adapters: list[JobSourceAdapter] = [
        RemotiveApiAdapter(gateway),
        ArbeitnowApiAdapter(gateway),
        GreenhouseBoardAdapter(gateway),
        LeverBoardAdapter(gateway),
        AshbyBoardAdapter(gateway),
        SmartRecruitersAdapter(gateway),
        AdzunaAdapter(gateway, app_id=adzuna_app_id, app_key=adzuna_app_key),
        JoobleAdapter(gateway, api_key=jooble_api_key),
        RssFeedAdapter(gateway),
        UserUrlAdapter(gateway),
        CompanyCareersAdapter(gateway),
        *build_browser_assisted_adapters().values(),
    ]
    return {adapter.source_id: adapter for adapter in adapters}
