"""Optional API-keyed job aggregators: Adzuna and Jooble (honest unconfigured status)."""

from __future__ import annotations

from urllib.parse import urlencode

from app.modules.discovery.adapters.outbound.sources.base import (
    BaseJobSourceAdapter,
    RateLimitedError,
    SourceHttpGateway,
    extract_domain,
    html_to_clean_text,
    matches_query_terms,
    parse_iso_datetime,
)
from app.modules.discovery.application.ports import (
    AdapterSearchResult,
    RawJobListing,
    SourceCapability,
    SourceQuery,
    SourceStatusInfo,
)

_ADZUNA_COUNTRIES = frozenset(
    {"in", "us", "gb", "ca", "au", "de", "fr", "nl", "sg", "nz", "za", "pl", "br", "mx"}
)


class AdzunaAdapter(BaseJobSourceAdapter):
    """Official Adzuna API adapter (multi-country including India, US, UK, EU)."""

    source_id = "adzuna"
    display_name = "Adzuna"
    capability: SourceCapability = "official_api"
    region_focus = ("india", "us", "uk", "europe", "global")

    def __init__(
        self,
        gateway: SourceHttpGateway,
        *,
        app_id: str | None = "",
        app_key: str | None = "",
    ) -> None:
        super().__init__(gateway)
        self._app_id = (app_id or "").strip()
        self._app_key = (app_key or "").strip()

    @property
    def is_configured(self) -> bool:
        return bool(self._app_id and self._app_key)

    def get_source_status(self) -> SourceStatusInfo:
        if not self.is_configured:
            return SourceStatusInfo(
                source_id=self.source_id,
                display_name=self.display_name,
                capability=self.capability,
                status="unconfigured",
                configured=False,
                supports_live_search=True,
                notes=(
                    "Optional official aggregator API (supports India, US, UK, EU). "
                    "Set discovery.adzuna_app_id and discovery.adzuna_app_key to enable."
                ),
                region_focus=self.region_focus,
            )
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            notes="Configured official Adzuna API.",
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        if not self.is_configured:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="skipped_unconfigured",
                notes="Adzuna API credentials are not configured.",
            )

        raw_cc = query.country_code.lower()
        country = raw_cc if raw_cc in _ADZUNA_COUNTRIES else "in"
        what = " ".join(query.keywords[:3]).strip() or "software engineer"
        where = query.locations[0].strip() if query.locations else ""
        params: dict[str, str | int] = {
            "app_id": self._app_id,
            "app_key": self._app_key,
            "results_per_page": min(max(query.max_results, 10), 50),
            "what": what,
            "content-type": "application/json",
        }
        if where and where.lower() != "remote":
            params["where"] = where

        url = f"https://api.adzuna.com/v1/api/jobs/{country}/search/1?{urlencode(params)}"
        try:
            resp = await self._gateway.get(url)
            if resp.status_code != 200:
                return AdapterSearchResult(
                    source_id=self.source_id,
                    status="failed",
                    error=f"Adzuna API returned HTTP {resp.status_code}",
                    requests_made=1,
                )
            payload = resp.json()
            items = payload.get("results") if isinstance(payload, dict) else []
            if not isinstance(items, list):
                items = []

            collected: dict[str, RawJobListing] = {}
            for item in items:
                if not isinstance(item, dict):
                    continue
                jid = str(item.get("id") or "").strip()
                title = html_to_clean_text(str(item.get("title") or ""))
                job_url = str(item.get("redirect_url") or "").strip()
                if not jid or not title or not job_url:
                    continue
                comp = item.get("company")
                company = (
                    str(comp.get("display_name") or "").strip() if isinstance(comp, dict) else ""
                )
                loc = item.get("location")
                loc_str = (
                    str(loc.get("display_name") or "").strip() if isinstance(loc, dict) else None
                )
                desc = html_to_clean_text(str(item.get("description") or ""))
                if query.excluded_keywords and not matches_query_terms(
                    f"{title} {desc[:800]}", (), query.excluded_keywords
                ):
                    continue
                sal_min = item.get("salary_min")
                sal_max = item.get("salary_max")
                salary: str | None = None
                if sal_min is not None and sal_max is not None:
                    salary = f"{sal_min:g}-{sal_max:g}"
                elif sal_min is not None:
                    salary = f"{sal_min:g}+"
                listing = RawJobListing(
                    source=self.source_id,
                    source_job_id=jid,
                    company_name=company or "Adzuna Employer",
                    company_domain=extract_domain(job_url),
                    job_title=title,
                    job_url=job_url,
                    location=loc_str,
                    work_mode="remote" if loc_str and "remote" in loc_str.lower() else None,
                    employment_type=str(item.get("contract_time") or "").strip() or None,
                    salary_range=salary,
                    job_description=desc or None,
                    posted_at=parse_iso_datetime(item.get("created")),
                    provenance={"country": country, "api": "adzuna-v1"},
                )
                ok, _ = self.validate_job(listing)
                if ok:
                    collected[jid] = listing

            return AdapterSearchResult(
                source_id=self.source_id,
                status="completed",
                jobs=tuple(collected.values())[: query.max_results],
                requests_made=1,
            )
        except RateLimitedError as err:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="rate_limited",
                error=str(err),
                requests_made=1,
            )
        except Exception as err:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="failed",
                error=str(err),
                requests_made=1,
            )


class JoobleAdapter(BaseJobSourceAdapter):
    """Official Jooble REST API adapter."""

    source_id = "jooble"
    display_name = "Jooble"
    capability: SourceCapability = "official_api"
    region_focus = ("india", "us", "uk", "global")

    def __init__(self, gateway: SourceHttpGateway, *, api_key: str | None = "") -> None:
        super().__init__(gateway)
        self._api_key = (api_key or "").strip()

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    def get_source_status(self) -> SourceStatusInfo:
        if not self.is_configured:
            return SourceStatusInfo(
                source_id=self.source_id,
                display_name=self.display_name,
                capability=self.capability,
                status="unconfigured",
                configured=False,
                supports_live_search=True,
                notes=(
                    "Optional official Jooble REST API. Set discovery.jooble_api_key to enable."
                ),
                region_focus=self.region_focus,
            )
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            notes="Configured official Jooble API.",
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        if not self.is_configured:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="skipped_unconfigured",
                notes="Jooble API key is not configured.",
            )

        keywords = " ".join(query.keywords[:3]).strip() or "software engineer"
        location = query.locations[0].strip() if query.locations else ""
        url = f"https://jooble.org/api/{self._api_key}"
        body = {"keywords": keywords, "location": location, "page": 1}

        try:
            resp = await self._gateway.request("POST", url, json_body=body, use_cache=True)
            if resp.status_code != 200:
                return AdapterSearchResult(
                    source_id=self.source_id,
                    status="failed",
                    error=f"Jooble API returned HTTP {resp.status_code}",
                    requests_made=1,
                )
            payload = resp.json()
            items = payload.get("jobs") if isinstance(payload, dict) else []
            if not isinstance(items, list):
                items = []

            collected: dict[str, RawJobListing] = {}
            for item in items:
                if not isinstance(item, dict):
                    continue
                jid = str(item.get("id") or "").strip()
                title = html_to_clean_text(str(item.get("title") or ""))
                job_url = str(item.get("link") or "").strip()
                if not jid or not title or not job_url:
                    continue
                company = str(item.get("company") or "").strip()
                loc_str = str(item.get("location") or "").strip() or None
                desc = html_to_clean_text(str(item.get("snippet") or ""))
                if query.excluded_keywords and not matches_query_terms(
                    f"{title} {desc[:800]}", (), query.excluded_keywords
                ):
                    continue
                salary = str(item.get("salary") or "").strip() or None
                listing = RawJobListing(
                    source=self.source_id,
                    source_job_id=jid,
                    company_name=company or "Jooble Employer",
                    company_domain=extract_domain(job_url),
                    job_title=title,
                    job_url=job_url,
                    location=loc_str,
                    work_mode="remote" if loc_str and "remote" in loc_str.lower() else None,
                    employment_type=str(item.get("type") or "").strip() or None,
                    salary_range=salary,
                    job_description=desc or None,
                    posted_at=parse_iso_datetime(item.get("updated")),
                    provenance={"source": item.get("source"), "api": "jooble-v1"},
                )
                ok, _ = self.validate_job(listing)
                if ok:
                    collected[jid] = listing

            return AdapterSearchResult(
                source_id=self.source_id,
                status="completed",
                jobs=tuple(collected.values())[: query.max_results],
                requests_made=1,
            )
        except RateLimitedError as err:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="rate_limited",
                error=str(err),
                requests_made=1,
            )
        except Exception as err:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="failed",
                error=str(err),
                requests_made=1,
            )
