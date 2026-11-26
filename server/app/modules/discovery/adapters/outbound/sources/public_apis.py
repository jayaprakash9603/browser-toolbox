"""Public official JSON job API adapters: Remotive and Arbeitnow."""

from __future__ import annotations

from urllib.parse import urlencode

from app.modules.discovery.adapters.outbound.sources.base import (
    BaseJobSourceAdapter,
    RateLimitedError,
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


class RemotiveApiAdapter(BaseJobSourceAdapter):
    """Official Remotive public remote-jobs JSON API adapter."""

    source_id = "remotive"
    display_name = "Remotive"
    capability: SourceCapability = "official_api"
    region_focus = ("global", "remote")

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            notes="Official public Remotive API for remote technology roles.",
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        search_terms = list(query.keywords[:3]) or [""]
        collected: dict[str, RawJobListing] = {}
        requests_made = 0

        try:
            for term in search_terms:
                params: dict[str, str | int] = {"limit": min(max(query.max_results, 10), 100)}
                if term.strip():
                    params["search"] = term.strip()
                url = f"https://remotive.com/api/remote-jobs?{urlencode(params)}"
                requests_made += 1
                resp = await self._gateway.get(url)
                if resp.status_code != 200:
                    if not collected:
                        return AdapterSearchResult(
                            source_id=self.source_id,
                            status="failed",
                            error=f"Remotive API returned HTTP {resp.status_code}",
                            requests_made=requests_made,
                        )
                    continue

                payload = resp.json()
                jobs_raw = payload.get("jobs") if isinstance(payload, dict) else []
                if not isinstance(jobs_raw, list):
                    continue
                for item in jobs_raw:
                    if not isinstance(item, dict):
                        continue
                    job_id = str(item.get("id") or "").strip()
                    title = str(item.get("title") or "").strip()
                    company = str(item.get("company_name") or "").strip()
                    job_url = str(item.get("url") or "").strip()
                    if not job_id or not title or not job_url:
                        continue
                    desc = html_to_clean_text(str(item.get("description") or ""))
                    if query.excluded_keywords and not matches_query_terms(
                        f"{title} {desc[:1000]}", (), query.excluded_keywords
                    ):
                        continue
                    tags = tuple(str(t).strip() for t in (item.get("tags") or []) if str(t).strip())
                    salary = str(item.get("salary") or "").strip() or None
                    location = (
                        str(item.get("candidate_required_location") or "").strip() or "Remote"
                    )
                    listing = RawJobListing(
                        source=self.source_id,
                        source_job_id=job_id,
                        company_name=company or "Remotive Employer",
                        company_domain=extract_domain(job_url),
                        company_logo_url=(
                            str(item.get("company_logo")).strip()
                            if item.get("company_logo")
                            else None
                        ),
                        job_title=title,
                        job_url=job_url,
                        location=location,
                        work_mode="remote",
                        employment_type=str(item.get("job_type") or "").strip() or None,
                        salary_range=salary,
                        job_description=desc or None,
                        required_skills=tags[:15],
                        posted_at=parse_iso_datetime(item.get("publication_date")),
                        provenance={"category": item.get("category"), "api": "remotive-v1"},
                    )
                    ok, _ = self.validate_job(listing)
                    if ok:
                        collected[job_id] = listing
                    if len(collected) >= query.max_results:
                        break
                if len(collected) >= query.max_results:
                    break

            return AdapterSearchResult(
                source_id=self.source_id,
                status="completed",
                jobs=tuple(collected.values())[: query.max_results],
                requests_made=requests_made,
            )
        except RateLimitedError as err:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="rate_limited",
                jobs=tuple(collected.values()),
                error=str(err),
                requests_made=requests_made,
            )
        except Exception as err:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="failed",
                jobs=tuple(collected.values()),
                error=str(err),
                requests_made=requests_made,
            )


class ArbeitnowApiAdapter(BaseJobSourceAdapter):
    """Official Arbeitnow public job board JSON API adapter."""

    source_id = "arbeitnow"
    display_name = "Arbeitnow"
    capability: SourceCapability = "official_api"
    region_focus = ("europe", "global", "remote")

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            notes="Official public Arbeitnow job board API (remote & European tech roles).",
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        collected: dict[str, RawJobListing] = {}
        requests_made = 0
        max_pages = 3

        try:
            for page in range(1, max_pages + 1):
                url = f"https://www.arbeitnow.com/api/job-board-api?page={page}"
                requests_made += 1
                resp = await self._gateway.get(url)
                if resp.status_code != 200:
                    if not collected:
                        return AdapterSearchResult(
                            source_id=self.source_id,
                            status="failed",
                            error=f"Arbeitnow API returned HTTP {resp.status_code}",
                            requests_made=requests_made,
                        )
                    break

                payload = resp.json()
                data = payload.get("data") if isinstance(payload, dict) else []
                if not isinstance(data, list) or not data:
                    break

                for item in data:
                    if not isinstance(item, dict):
                        continue
                    slug = str(item.get("slug") or "").strip()
                    title = str(item.get("title") or "").strip()
                    company = str(item.get("company_name") or "").strip()
                    job_url = str(item.get("url") or "").strip()
                    if not slug or not title or not job_url:
                        continue
                    desc = html_to_clean_text(str(item.get("description") or ""))
                    tags = tuple(str(t).strip() for t in (item.get("tags") or []) if str(t).strip())
                    searchable = f"{title} {company} {' '.join(tags)} {desc[:1200]}"
                    if not matches_query_terms(searchable, query.keywords, query.excluded_keywords):
                        continue
                    is_remote = bool(item.get("remote"))
                    job_types = [
                        str(x).strip() for x in (item.get("job_types") or []) if str(x).strip()
                    ]
                    listing = RawJobListing(
                        source=self.source_id,
                        source_job_id=slug,
                        company_name=company or "Arbeitnow Employer",
                        company_domain=extract_domain(job_url),
                        job_title=title,
                        job_url=job_url,
                        location=str(item.get("location") or "").strip() or None,
                        work_mode="remote" if is_remote else None,
                        employment_type=", ".join(job_types) if job_types else None,
                        job_description=desc or None,
                        required_skills=tags[:15],
                        posted_at=parse_iso_datetime(item.get("created_at")),
                        provenance={"api": "arbeitnow-v1"},
                    )
                    ok, _ = self.validate_job(listing)
                    if ok:
                        collected[slug] = listing
                    if len(collected) >= query.max_results:
                        break
                if len(collected) >= query.max_results:
                    break
                links = payload.get("links") if isinstance(payload, dict) else None
                if isinstance(links, dict) and not links.get("next"):
                    break

            return AdapterSearchResult(
                source_id=self.source_id,
                status="completed",
                jobs=tuple(collected.values())[: query.max_results],
                requests_made=requests_made,
            )
        except RateLimitedError as err:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="rate_limited",
                jobs=tuple(collected.values()),
                error=str(err),
                requests_made=requests_made,
            )
        except Exception as err:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="failed",
                jobs=tuple(collected.values()),
                error=str(err),
                requests_made=requests_made,
            )
