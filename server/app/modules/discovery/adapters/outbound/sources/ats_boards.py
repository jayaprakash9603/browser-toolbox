"""Official public ATS board API adapters: Greenhouse, Lever, Ashby, and SmartRecruiters."""

from __future__ import annotations

from typing import Any
from urllib.parse import quote, urlencode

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


def _select_boards(query: SourceQuery, ats_type: str) -> list[dict[str, Any]]:
    matched: list[dict[str, Any]] = []
    for board in query.company_boards:
        if str(board.get("ats_type") or "").strip().lower() == ats_type:
            token = str(board.get("board_token") or "").strip()
            if token:
                matched.append(board)
    return matched


class GreenhouseBoardAdapter(BaseJobSourceAdapter):
    """Official Greenhouse public Job Board API (`boards-api.greenhouse.io`)."""

    source_id = "greenhouse"
    display_name = "Greenhouse Boards"
    capability: SourceCapability = "official_api"
    requires_company_boards = True
    region_focus = ("global",)

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            requires_company_boards=True,
            notes=(
                "Official Greenhouse Job Board API. Searches companies in your Watchlist "
                "whose ATS is Greenhouse."
            ),
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        boards = _select_boards(query, "greenhouse")
        if not boards:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="skipped_no_targets",
                notes="Add Greenhouse companies to your Company Watchlist to query live openings.",
            )

        collected: dict[str, RawJobListing] = {}
        requests_made = 0
        errors: list[str] = []

        for board in boards:
            token = str(board["board_token"]).strip()
            company_name = str(board.get("company_name") or token.title()).strip()
            company_domain = str(board.get("company_domain") or "").strip() or None
            url = (
                f"https://boards-api.greenhouse.io/v1/boards/{quote(token, safe='')}"
                "/jobs?content=true"
            )
            requests_made += 1
            try:
                resp = await self._gateway.get(url)
                if resp.status_code != 200:
                    errors.append(f"{token}: HTTP {resp.status_code}")
                    continue
                payload = resp.json()
                jobs_raw = payload.get("jobs") if isinstance(payload, dict) else []
                if not isinstance(jobs_raw, list):
                    continue
                for item in jobs_raw:
                    if not isinstance(item, dict):
                        continue
                    jid = str(item.get("id") or "").strip()
                    title = str(item.get("title") or "").strip()
                    job_url = str(item.get("absolute_url") or "").strip()
                    if not jid or not title or not job_url:
                        continue
                    desc = html_to_clean_text(str(item.get("content") or ""))
                    loc_obj = item.get("location")
                    loc = (
                        str(loc_obj.get("name") or "").strip()
                        if isinstance(loc_obj, dict)
                        else None
                    )
                    searchable = f"{title} {company_name} {loc or ''} {desc[:1200]}"
                    if not matches_query_terms(searchable, query.keywords, query.excluded_keywords):
                        continue
                    work_mode = (
                        "remote"
                        if loc and "remote" in loc.lower()
                        else ("hybrid" if loc and "hybrid" in loc.lower() else None)
                    )
                    key = f"{token}:{jid}"
                    listing = RawJobListing(
                        source=self.source_id,
                        source_job_id=key,
                        company_name=company_name,
                        company_domain=company_domain or extract_domain(job_url),
                        job_title=title,
                        job_url=job_url,
                        requisition_id=str(item.get("requisition_id") or "").strip() or None,
                        location=loc,
                        work_mode=work_mode,
                        job_description=desc or None,
                        posted_at=parse_iso_datetime(
                            item.get("first_published") or item.get("updated_at")
                        ),
                        provenance={"board_token": token, "api": "greenhouse-v1"},
                    )
                    ok, _ = self.validate_job(listing)
                    if ok:
                        collected[key] = listing
                    if len(collected) >= query.max_results:
                        break
            except RateLimitedError as err:
                return AdapterSearchResult(
                    source_id=self.source_id,
                    status="rate_limited",
                    jobs=tuple(collected.values()),
                    error=str(err),
                    requests_made=requests_made,
                )
            except Exception as err:
                errors.append(f"{token}: {err}")
            if len(collected) >= query.max_results:
                break

        status = "failed" if errors and not collected else "completed"
        return AdapterSearchResult(
            source_id=self.source_id,
            status=status,
            jobs=tuple(collected.values())[: query.max_results],
            error="; ".join(errors) if errors else None,
            requests_made=requests_made,
        )


class LeverBoardAdapter(BaseJobSourceAdapter):
    """Official Lever public Postings API (`api.lever.co`)."""

    source_id = "lever"
    display_name = "Lever Boards"
    capability: SourceCapability = "official_api"
    requires_company_boards = True
    region_focus = ("global",)

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            requires_company_boards=True,
            notes=(
                "Official Lever Postings API. Searches companies in your Watchlist "
                "whose ATS is Lever."
            ),
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        boards = _select_boards(query, "lever")
        if not boards:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="skipped_no_targets",
                notes="Add Lever companies to your Company Watchlist to query live openings.",
            )

        collected: dict[str, RawJobListing] = {}
        requests_made = 0
        errors: list[str] = []

        for board in boards:
            token = str(board["board_token"]).strip()
            company_name = str(board.get("company_name") or token.title()).strip()
            company_domain = str(board.get("company_domain") or "").strip() or None
            url = f"https://api.lever.co/v0/postings/{quote(token, safe='')}?mode=json"
            requests_made += 1
            try:
                resp = await self._gateway.get(url)
                if resp.status_code != 200:
                    errors.append(f"{token}: HTTP {resp.status_code}")
                    continue
                items = resp.json()
                if not isinstance(items, list):
                    continue
                for item in items:
                    if not isinstance(item, dict):
                        continue
                    jid = str(item.get("id") or "").strip()
                    title = str(item.get("text") or "").strip()
                    job_url = str(item.get("hostedUrl") or item.get("applyUrl") or "").strip()
                    if not jid or not title or not job_url:
                        continue
                    raw_cats = item.get("categories")
                    cats: dict[str, Any] = raw_cats if isinstance(raw_cats, dict) else {}
                    loc = str(cats.get("location") or "").strip() or None
                    commitment = str(cats.get("commitment") or "").strip() or None
                    workplace = str(item.get("workplaceType") or "").strip().lower()
                    work_mode = (
                        workplace
                        if workplace in ("remote", "hybrid", "onsite")
                        else ("remote" if loc and "remote" in loc.lower() else None)
                    )
                    raw_desc_plain = item.get("descriptionPlain")
                    desc_parts = [
                        str(
                            raw_desc_plain or html_to_clean_text(str(item.get("description") or ""))
                        )
                    ]
                    for section in item.get("lists") or []:
                        if isinstance(section, dict):
                            heading = str(section.get("text") or "").strip()
                            body = html_to_clean_text(str(section.get("content") or ""))
                            if heading or body:
                                desc_parts.append(f"{heading}\n{body}".strip())
                    desc = "\n\n".join(p for p in desc_parts if p).strip()
                    searchable = f"{title} {company_name} {loc or ''} {desc[:1200]}"
                    if not matches_query_terms(searchable, query.keywords, query.excluded_keywords):
                        continue
                    key = f"{token}:{jid}"
                    listing = RawJobListing(
                        source=self.source_id,
                        source_job_id=key,
                        company_name=company_name,
                        company_domain=company_domain or extract_domain(job_url),
                        job_title=title,
                        job_url=job_url,
                        location=loc,
                        work_mode=work_mode,
                        employment_type=commitment,
                        job_description=desc or None,
                        posted_at=parse_iso_datetime(item.get("createdAt")),
                        provenance={"board_token": token, "api": "lever-v0"},
                    )
                    ok, _ = self.validate_job(listing)
                    if ok:
                        collected[key] = listing
                    if len(collected) >= query.max_results:
                        break
            except RateLimitedError as err:
                return AdapterSearchResult(
                    source_id=self.source_id,
                    status="rate_limited",
                    jobs=tuple(collected.values()),
                    error=str(err),
                    requests_made=requests_made,
                )
            except Exception as err:
                errors.append(f"{token}: {err}")
            if len(collected) >= query.max_results:
                break

        status = "failed" if errors and not collected else "completed"
        return AdapterSearchResult(
            source_id=self.source_id,
            status=status,
            jobs=tuple(collected.values())[: query.max_results],
            error="; ".join(errors) if errors else None,
            requests_made=requests_made,
        )


class AshbyBoardAdapter(BaseJobSourceAdapter):
    """Official Ashby public Job Board API (`api.ashbyhq.com`)."""

    source_id = "ashby"
    display_name = "Ashby Boards"
    capability: SourceCapability = "official_api"
    requires_company_boards = True
    region_focus = ("global",)

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            requires_company_boards=True,
            notes=(
                "Official Ashby Posting API. Searches companies in your Watchlist "
                "whose ATS is Ashby."
            ),
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        boards = _select_boards(query, "ashby")
        if not boards:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="skipped_no_targets",
                notes="Add Ashby companies to your Company Watchlist to query live openings.",
            )

        collected: dict[str, RawJobListing] = {}
        requests_made = 0
        errors: list[str] = []

        for board in boards:
            token = str(board["board_token"]).strip()
            company_name = str(board.get("company_name") or token.title()).strip()
            company_domain = str(board.get("company_domain") or "").strip() or None
            url = (
                f"https://api.ashbyhq.com/posting-api/job-board/{quote(token, safe='')}"
                "?includeCompensation=true"
            )
            requests_made += 1
            try:
                resp = await self._gateway.get(url)
                if resp.status_code != 200:
                    errors.append(f"{token}: HTTP {resp.status_code}")
                    continue
                payload = resp.json()
                jobs_raw = payload.get("jobs") if isinstance(payload, dict) else []
                if not isinstance(jobs_raw, list):
                    continue
                for item in jobs_raw:
                    if not isinstance(item, dict):
                        continue
                    jid = str(item.get("id") or "").strip()
                    title = str(item.get("title") or "").strip()
                    job_url = str(item.get("jobUrl") or item.get("applyUrl") or "").strip()
                    if not jid or not title or not job_url:
                        continue
                    desc = str(
                        item.get("descriptionPlain")
                        or html_to_clean_text(str(item.get("descriptionHtml") or ""))
                    ).strip()
                    loc = str(item.get("location") or "").strip() or None
                    workplace = str(item.get("workplaceType") or "").strip().lower()
                    work_mode = (
                        "remote"
                        if item.get("isRemote") or "remote" in workplace
                        else (
                            "hybrid"
                            if "hybrid" in workplace
                            else ("onsite" if "onsite" in workplace else None)
                        )
                    )
                    comp = item.get("compensation")
                    salary = (
                        str(comp.get("compensationTierSummary") or "").strip() or None
                        if isinstance(comp, dict)
                        else None
                    )
                    searchable = f"{title} {company_name} {loc or ''} {desc[:1200]}"
                    if not matches_query_terms(searchable, query.keywords, query.excluded_keywords):
                        continue
                    key = f"{token}:{jid}"
                    listing = RawJobListing(
                        source=self.source_id,
                        source_job_id=key,
                        company_name=company_name,
                        company_domain=company_domain or extract_domain(job_url),
                        job_title=title,
                        job_url=job_url,
                        location=loc,
                        work_mode=work_mode,
                        employment_type=str(item.get("employmentType") or "").strip() or None,
                        salary_range=salary,
                        job_description=desc or None,
                        posted_at=parse_iso_datetime(item.get("publishedAt")),
                        provenance={"board_token": token, "api": "ashby-v1"},
                    )
                    ok, _ = self.validate_job(listing)
                    if ok:
                        collected[key] = listing
                    if len(collected) >= query.max_results:
                        break
            except RateLimitedError as err:
                return AdapterSearchResult(
                    source_id=self.source_id,
                    status="rate_limited",
                    jobs=tuple(collected.values()),
                    error=str(err),
                    requests_made=requests_made,
                )
            except Exception as err:
                errors.append(f"{token}: {err}")
            if len(collected) >= query.max_results:
                break

        status = "failed" if errors and not collected else "completed"
        return AdapterSearchResult(
            source_id=self.source_id,
            status=status,
            jobs=tuple(collected.values())[: query.max_results],
            error="; ".join(errors) if errors else None,
            requests_made=requests_made,
        )


class SmartRecruitersAdapter(BaseJobSourceAdapter):
    """Official SmartRecruiters public Postings API (`api.smartrecruiters.com`)."""

    source_id = "smartrecruiters"
    display_name = "SmartRecruiters Boards"
    capability: SourceCapability = "official_api"
    requires_company_boards = True
    region_focus = ("global",)

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            requires_company_boards=True,
            notes=(
                "Official SmartRecruiters Postings API. Searches companies in your Watchlist "
                "whose ATS is SmartRecruiters."
            ),
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        boards = _select_boards(query, "smartrecruiters")
        if not boards:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="skipped_no_targets",
                notes=(
                    "Add SmartRecruiters companies to your Company Watchlist "
                    "to query live openings."
                ),
            )

        collected: dict[str, RawJobListing] = {}
        requests_made = 0
        errors: list[str] = []
        primary_q = query.keywords[0].strip() if query.keywords else ""

        for board in boards:
            token = str(board["board_token"]).strip()
            company_name = str(board.get("company_name") or token.title()).strip()
            company_domain = str(board.get("company_domain") or "").strip() or None
            params: dict[str, str | int] = {"limit": min(max(query.max_results, 20), 100)}
            if primary_q:
                params["q"] = primary_q
            url = (
                f"https://api.smartrecruiters.com/v1/companies/{quote(token, safe='')}/postings"
                f"?{urlencode(params)}"
            )
            requests_made += 1
            try:
                resp = await self._gateway.get(url)
                if resp.status_code != 200:
                    errors.append(f"{token}: HTTP {resp.status_code}")
                    continue
                payload = resp.json()
                items = payload.get("content") if isinstance(payload, dict) else []
                if not isinstance(items, list):
                    continue
                for item in items:
                    if not isinstance(item, dict):
                        continue
                    jid = str(item.get("id") or "").strip()
                    title = str(item.get("name") or "").strip()
                    if not jid or not title:
                        continue
                    job_url = f"https://jobs.smartrecruiters.com/{token}/{jid}"
                    raw_loc = item.get("location")
                    loc_obj: dict[str, Any] = raw_loc if isinstance(raw_loc, dict) else {}
                    loc_parts = [
                        str(loc_obj.get(k) or "").strip()
                        for k in ("city", "region", "country")
                        if loc_obj.get(k)
                    ]
                    loc = ", ".join(loc_parts) or None
                    work_mode = "remote" if loc_obj.get("remote") else None
                    emp = item.get("typeOfEmployment")
                    emp_label = (
                        str(emp.get("label") or "").strip() if isinstance(emp, dict) else None
                    )
                    comp_obj = item.get("company")
                    c_name = (
                        str(comp_obj.get("name") or company_name).strip()
                        if isinstance(comp_obj, dict)
                        else company_name
                    )
                    searchable = f"{title} {c_name} {loc or ''}"
                    if not matches_query_terms(searchable, query.keywords, query.excluded_keywords):
                        continue
                    key = f"{token}:{jid}"
                    listing = RawJobListing(
                        source=self.source_id,
                        source_job_id=key,
                        company_name=c_name,
                        company_domain=company_domain or extract_domain(job_url),
                        job_title=title,
                        job_url=job_url,
                        requisition_id=str(item.get("refNumber") or "").strip() or None,
                        location=loc,
                        work_mode=work_mode,
                        employment_type=emp_label,
                        posted_at=parse_iso_datetime(item.get("releasedDate")),
                        provenance={"board_token": token, "api": "smartrecruiters-v1"},
                    )
                    ok, _ = self.validate_job(listing)
                    if ok:
                        collected[key] = listing
                    if len(collected) >= query.max_results:
                        break
            except RateLimitedError as err:
                return AdapterSearchResult(
                    source_id=self.source_id,
                    status="rate_limited",
                    jobs=tuple(collected.values()),
                    error=str(err),
                    requests_made=requests_made,
                )
            except Exception as err:
                errors.append(f"{token}: {err}")
            if len(collected) >= query.max_results:
                break

        status = "failed" if errors and not collected else "completed"
        return AdapterSearchResult(
            source_id=self.source_id,
            status=status,
            jobs=tuple(collected.values())[: query.max_results],
            error="; ".join(errors) if errors else None,
            requests_made=requests_made,
        )
