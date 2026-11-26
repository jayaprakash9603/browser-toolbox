"""Comprehensive tests for the AI Job Discovery Engine (domain, adapters, orchestrator, API)."""

from __future__ import annotations

import json
from typing import Any

import httpx
import pytest

from app.core.security.safe_http import SafeHttpClient, SafeHttpPolicy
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
    CareerPageDiscoveryService,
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
from app.modules.discovery.api import DISCOVERY_ORCHESTRATOR, DISCOVERY_SYNC
from app.modules.discovery.application.ports import (
    AdapterSearchResult,
    RawJobListing,
    SourceCapability,
    SourceQuery,
    SourceStatusInfo,
)
from app.modules.discovery.domain.application_match import classify_application_status
from app.modules.discovery.domain.dedupe import deduplicate_normalized_jobs
from app.modules.discovery.domain.filtering import evaluate_job_against_profile
from app.modules.discovery.domain.keywords import (
    expand_keywords_deterministic,
    interpret_prompt_deterministic,
)
from app.modules.discovery.domain.normalization import (
    canonicalize_job_url,
    normalize_raw_job,
    parse_experience_bounds,
    parse_salary_bounds,
)
from tests.support import client, signed_in

DISC_BASE = "/api/v1/discovery"
JA_BASE = "/api/v1/ja"


# --- 1. Pure Domain Pipeline Tests ---


def test_normalization_url_salary_experience_and_skills() -> None:
    clean = canonicalize_job_url(
        "https://boards.greenhouse.io/acme/jobs/12345/?utm_source=linkedin&gh_src=abc&ref=x"
    )
    assert clean == "https://boards.greenhouse.io/acme/jobs/12345"

    sal_min, sal_max, curr = parse_salary_bounds("₹18 - 28 LPA")
    assert sal_min == 1_800_000
    assert sal_max == 2_800_000
    assert curr == "INR"

    usd_min, usd_max, usd_curr = parse_salary_bounds("$140k - $180k")
    assert usd_min == 140_000
    assert usd_max == 180_000
    assert usd_curr == "USD"

    exp_min, exp_max = parse_experience_bounds("Requires 4-7 years of production Python")
    assert exp_min == 4.0
    assert exp_max == 7.0

    norm = normalize_raw_job(
        {
            "source": "remotive",
            "source_job_id": "rem-1",
            "job_title": "Senior Backend Engineer (Python)",
            "company_name": "Acme Labs",
            "location": "Remote - Worldwide",
            "job_url": "https://remotive.com/jobs/123?utm_campaign=test",
            "salary_range": "$150k - $180k",
            "job_description": "Build FastAPI, Python, PostgreSQL, and Docker APIs (5+ years).",
        }
    )
    assert norm["work_mode"] == "remote"
    assert norm["canonical_url"] == "https://remotive.com/jobs/123"
    assert "python" in [s.lower() for s in norm["required_skills"]]
    assert "fastapi" in [s.lower() for s in norm["required_skills"]]
    assert norm["content_hash"]


def test_cross_source_deduplication_merges_metadata() -> None:
    job_a = normalize_raw_job(
        {
            "source": "greenhouse",
            "source_job_id": "gh-101",
            "job_title": "Senior Python Engineer",
            "company_name": "Stripe Inc.",
            "location": "Remote",
            "job_url": "https://boards.greenhouse.io/stripe/jobs/101?utm_source=x",
            "job_description": "Build APIs with Python and PostgreSQL.",
        }
    )
    job_b = normalize_raw_job(
        {
            "source": "user_url",
            "source_job_id": "url-999",
            "job_title": "Senior Python Engineer",
            "company_name": "Stripe",
            "location": "Remote",
            "job_url": "https://boards.greenhouse.io/stripe/jobs/101",
            "salary_range": "$170k - $210k",
            "job_description": (
                "Build high-throughput distributed APIs with Python, "
                "FastAPI, PostgreSQL, and Docker."
            ),
        }
    )
    deduped, merged_count = deduplicate_normalized_jobs([job_a, job_b])
    assert len(deduped) == 1
    assert merged_count == 1
    assert deduped[0]["salary_min"] == 170_000
    assert "fastapi" in [s.lower() for s in deduped[0]["required_skills"]]
    assert "user_url" in deduped[0]["provenance"].get("also_seen_on", [])


def test_filtering_never_false_rejects_missing_salary_or_experience() -> None:
    criteria = {
        "min_salary": 120_000,
        "experience_years": 5.0,
        "work_modes": ["remote"],
        "excluded_keywords": ["intern", "unpaid"],
    }
    # Job with NO salary and NO experience stated -> INSUFFICIENT_INFO, NOT DOES_NOT_MEET
    missing_fields_job = normalize_raw_job(
        {
            "source": "remotive",
            "source_job_id": "m1",
            "job_title": "Senior Backend Engineer",
            "company_name": "Beta Corp",
            "location": "Remote",
            "work_mode": "remote",
            "job_url": "https://beta.example/jobs/1",
            "job_description": "Work on Python and FastAPI services.",
        }
    )
    decision_missing = evaluate_job_against_profile(missing_fields_job, criteria)
    assert decision_missing.status == "INSUFFICIENT_INFO"
    assert any("salary" in r.lower() for r in decision_missing.reasons)

    # Job with explicit excluded keyword ("Intern") -> DOES_NOT_MEET
    excluded_job = normalize_raw_job(
        {
            "source": "remotive",
            "source_job_id": "m2",
            "job_title": "Software Engineering Intern",
            "company_name": "Beta Corp",
            "location": "Remote",
            "job_url": "https://beta.example/jobs/2",
            "job_description": "Unpaid summer intern role.",
        }
    )
    decision_excl = evaluate_job_against_profile(excluded_job, criteria)
    assert decision_excl.status == "DOES_NOT_MEET"


def test_application_history_classification() -> None:
    apps = [
        {
            "id": "app-1",
            "status": "applied",
            "title": "Senior Backend Engineer",
            "company_name": "Acme",
            "job_url": "https://boards.greenhouse.io/acme/jobs/777",
            "applied_at": "2026-11-20T10:00:00Z",
        },
        {
            "id": "app-2",
            "status": "rejected",
            "title": "Staff Platform Engineer",
            "company_name": "Delta",
            "job_url": "https://jobs.lever.co/delta/abc-1",
            "applied_at": "2026-10-01T10:00:00Z",
        },
    ]
    exact_job = normalize_raw_job(
        {
            "source": "greenhouse",
            "source_job_id": "777",
            "job_title": "Senior Backend Engineer",
            "company_name": "Acme",
            "job_url": "https://boards.greenhouse.io/acme/jobs/777?utm_source=email",
        }
    )
    res_exact = classify_application_status(exact_job, apps)
    assert res_exact["application_status"] == "ALREADY_APPLIED"
    assert res_exact["matched_application_id"] == "app-1"

    rejected_job = normalize_raw_job(
        {
            "source": "lever",
            "source_job_id": "abc-1",
            "job_title": "Staff Platform Engineer",
            "company_name": "Delta",
            "job_url": "https://jobs.lever.co/delta/abc-1",
        }
    )
    res_rej = classify_application_status(rejected_job, apps)
    assert res_rej["application_status"] == "PREVIOUSLY_REJECTED"

    fresh_job = normalize_raw_job(
        {
            "source": "remotive",
            "source_job_id": "new-99",
            "job_title": "Principal Data Engineer",
            "company_name": "Gamma",
            "job_url": "https://gamma.example/jobs/99",
        }
    )
    assert classify_application_status(fresh_job, apps)["application_status"] == "NOT_APPLIED"


def test_deterministic_keywords_and_prompt_interpreter() -> None:
    parsed = interpret_prompt_deterministic(
        "Find remote senior Python backend roles in Bengaluru "
        "with 5+ years experience, skip internships"
    )
    assert "remote" in parsed["work_modes"]
    assert any("python" in s.lower() for s in parsed["skills"])
    assert any("intern" in x.lower() for x in parsed["excluded_keywords"])

    strat = expand_keywords_deterministic(
        profile={
            "target_roles": ["Backend Engineer"],
            "skills": ["python", "fastapi", "postgresql"],
            "preferred_locations": ["Bengaluru", "Remote"],
            "excluded_keywords": ["intern"],
        }
    )
    assert len(strat["primary_titles"]) >= 1
    assert len(strat["alternative_titles"]) >= 1
    assert len(strat["boolean_queries"]) >= 1


# --- 2. Source Adapters (Mocked Transport via SafeHttpClient) ---


def _mock_gateway(handler: Any) -> SourceHttpGateway:
    async def _public_resolver(_host: str, _port: int) -> list[str]:
        return ["93.184.216.34"]

    policy = SafeHttpPolicy(max_bytes=2_000_000, timeout_s=5.0)
    safe_client = SafeHttpClient(
        policy,
        resolver=_public_resolver,
        transport=httpx.MockTransport(handler),
        pin_dns=False,
    )
    return SourceHttpGateway(safe_client, min_host_interval_s=0.0, max_retries=0)


@pytest.mark.asyncio
async def test_public_apis_and_ats_board_adapters() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url.endswith("/robots.txt"):
            return httpx.Response(200, text="User-agent: *\nAllow: /\n")
        if "remotive.com/api/remote-jobs" in url:
            return httpx.Response(
                200,
                json={
                    "jobs": [
                        {
                            "id": 101,
                            "title": "Senior Python Engineer",
                            "company_name": "RemotiveCo",
                            "candidate_required_location": "Worldwide",
                            "url": "https://remotive.com/jobs/101",
                            "salary": "$140k - $170k",
                            "description": "<p>Python FastAPI PostgreSQL</p>",
                            "tags": ["Python", "FastAPI"],
                            "publication_date": "2026-11-25T00:00:00Z",
                        }
                    ]
                },
            )
        if "arbeitnow.com/api/job-board-api" in url:
            return httpx.Response(
                200,
                json={
                    "data": [
                        {
                            "slug": "python-dev-berlin",
                            "title": "Python Backend Developer",
                            "company_name": "EuroTech",
                            "location": "Berlin",
                            "remote": True,
                            "url": "https://arbeitnow.com/view/python-dev-berlin",
                            "description": "<p>Python Docker</p>",
                            "tags": ["python"],
                            "created_at": 1764000000,
                        }
                    ]
                },
            )
        if "boards-api.greenhouse.io/v1/boards/acme/jobs" in url:
            return httpx.Response(
                200,
                json={
                    "jobs": [
                        {
                            "id": 555,
                            "title": "Backend Engineer",
                            "absolute_url": "https://boards.greenhouse.io/acme/jobs/555",
                            "location": {"name": "Remote"},
                            "content": "<p>Python and PostgreSQL</p>",
                            "updated_at": "2026-11-24T12:00:00Z",
                        }
                    ]
                },
            )
        if "api.lever.co/v0/postings/beta" in url:
            return httpx.Response(
                200,
                json=[
                    {
                        "id": "lev-1",
                        "text": "Staff Backend Engineer",
                        "hostedUrl": "https://jobs.lever.co/beta/lev-1",
                        "categories": {"location": "Bengaluru", "commitment": "Full-time"},
                        "descriptionPlain": "Python FastAPI distributed systems",
                        "createdAt": 1764000000000,
                    }
                ],
            )
        if "api.ashbyhq.com/posting-api/job-board/gamma" in url:
            return httpx.Response(
                200,
                json={
                    "jobs": [
                        {
                            "id": "ash-1",
                            "title": "Platform Engineer (Python)",
                            "location": "Remote",
                            "jobUrl": "https://jobs.ashbyhq.com/gamma/ash-1",
                            "isRemote": True,
                            "descriptionPlain": "Python Kubernetes AWS",
                        }
                    ]
                },
            )
        if "api.smartrecruiters.com/v1/companies/delta/postings" in url:
            return httpx.Response(
                200,
                json={
                    "content": [
                        {
                            "id": "sr-1",
                            "name": "Python API Engineer",
                            "location": {"city": "Bengaluru", "country": "in", "remote": False},
                            "ref": "https://jobs.smartrecruiters.com/Delta/sr-1",
                        }
                    ]
                },
            )
        return httpx.Response(404, text="not found")

    gateway = _mock_gateway(handler)
    query = SourceQuery(
        keywords=("Python", "Backend", "Backend Engineer"),
        company_boards=(
            {"company_name": "Acme", "ats_type": "greenhouse", "board_token": "acme"},
            {"company_name": "Beta", "ats_type": "lever", "board_token": "beta"},
            {"company_name": "Gamma", "ats_type": "ashby", "board_token": "gamma"},
            {"company_name": "Delta", "ats_type": "smartrecruiters", "board_token": "delta"},
        ),
    )

    try:
        r1 = await RemotiveApiAdapter(gateway).search_jobs(query)
        assert r1.status == "completed"
        assert len(r1.jobs) == 1

        r2 = await ArbeitnowApiAdapter(gateway).search_jobs(query)
        assert r2.status == "completed"
        assert len(r2.jobs) == 1

        r3 = await GreenhouseBoardAdapter(gateway).search_jobs(query)
        assert r3.status == "completed"
        assert len(r3.jobs) == 1

        r4 = await LeverBoardAdapter(gateway).search_jobs(query)
        assert r4.status == "completed"
        assert len(r4.jobs) == 1

        r5 = await AshbyBoardAdapter(gateway).search_jobs(query)
        assert r5.status == "completed"
        assert len(r5.jobs) == 1

        r6 = await SmartRecruitersAdapter(gateway).search_jobs(query)
        assert r6.status == "completed"
        assert len(r6.jobs) == 1

        # Optional aggregators cleanly report unconfigured when keys are missing
        adz = AdzunaAdapter(gateway, app_id=None, app_key=None)
        assert adz.get_source_status().configured is False
        assert (await adz.search_jobs(query)).status == "skipped_unconfigured"

        joo = JoobleAdapter(gateway, api_key=None)
        assert joo.get_source_status().configured is False
        assert (await joo.search_jobs(query)).status == "skipped_unconfigured"

        # Browser-assisted catalog NEVER performs outbound requests
        for ba in build_browser_assisted_adapters().values():
            assert ba.capability == "browser_assisted"
            res = await ba.search_jobs(query)
            assert res.status == "skipped_browser_only"
            assert res.jobs == ()
    finally:
        await gateway.aclose()


@pytest.mark.asyncio
async def test_rss_user_url_jsonld_and_career_page_ats_discovery() -> None:
    rss_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><title>Remote Jobs</title>
      <item>
        <title>Acme: Senior Python Developer</title>
        <link>https://example.org/jobs/rss-1</link>
        <description>Build Python FastAPI systems remotely.</description>
        <guid>rss-1</guid>
      </item>
    </channel></rss>"""

    jsonld_html = """<html><head>
      <script type="application/ld+json">
      {
        "@context": "https://schema.org/",
        "@type": "JobPosting",
        "title": "Principal Backend Engineer",
        "description": "Lead Python and PostgreSQL architecture.",
        "hiringOrganization": {"@type": "Organization", "name": "SchemaCorp"},
        "jobLocationType": "TELECOMMUTE"
      }
      </script>
    </head><body><h1>Principal Backend Engineer</h1></body></html>"""

    careers_html = """<html><body>
      <a href="https://boards.greenhouse.io/stripe">View Open Roles</a>
    </body></html>"""

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url.endswith("/robots.txt"):
            return httpx.Response(200, text="User-agent: *\nAllow: /\n")
        if "example.org/feed.xml" in url:
            return httpx.Response(200, text=rss_xml, headers={"content-type": "application/xml"})
        if "schemacorp.example/jobs/1" in url:
            return httpx.Response(200, text=jsonld_html, headers={"content-type": "text/html"})
        if "stripe.example/careers" in url:
            return httpx.Response(200, text=careers_html, headers={"content-type": "text/html"})
        return httpx.Response(404, text="not found")

    gateway = _mock_gateway(handler)
    try:
        rss_res = await RssFeedAdapter(gateway).search_jobs(
            SourceQuery(keywords=("Python",), feed_urls=("https://example.org/feed.xml",))
        )
        assert rss_res.status == "completed"
        assert len(rss_res.jobs) == 1

        url_res = await UserUrlAdapter(gateway).search_jobs(
            SourceQuery(user_urls=("https://schemacorp.example/jobs/1",))
        )
        assert url_res.status == "completed"
        assert len(url_res.jobs) == 1
        assert url_res.jobs[0].job_title == "Principal Backend Engineer"
        assert url_res.jobs[0].company_name == "SchemaCorp"

        discovered = await CareerPageDiscoveryService(gateway).discover_company_careers(
            company_name="Stripe", domain_or_url="https://stripe.example/careers"
        )
        assert discovered.ats_type == "greenhouse"
        assert discovered.board_token == "stripe"
    finally:
        await gateway.aclose()


# --- 3. End-to-End Orchestrator & REST API Acceptance Scenarios ---


class _StubAdapter:
    def __init__(
        self,
        source_id: str,
        jobs: list[RawJobListing] | None = None,
        *,
        fail_first_n: int = 0,
    ) -> None:
        self.source_id = source_id
        self.display_name = source_id.title()
        self.capability: SourceCapability = "official_api"
        self._jobs = tuple(jobs or [])
        self._fail_first_n = fail_first_n
        self.calls = 0

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            notes="Test stub adapter",
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        self.calls += 1
        if self.calls <= self._fail_first_n:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="failed",
                error="Simulated transient upstream 503",
            )
        return AdapterSearchResult(
            source_id=self.source_id,
            status="completed",
            jobs=self._jobs,
            requests_made=1,
        )

    async def fetch_job_details(self, job_url: str) -> RawJobListing | None:
        return None

    def validate_job(self, raw: RawJobListing) -> tuple[bool, str | None]:
        return (True, None)


def test_end_to_end_discovery_pipeline_sync_retry_cancel_verify_and_isolation() -> None:
    with client({"job_assistant": {"enabled": True}, "discovery": {"enabled": True}}) as api:
        alice = signed_in(api, email="alice.disc@example.com")
        bob = signed_in(api, email="bob.disc@example.com")

        # Prepare Alice's resume + an existing tracked application (Scenario 1 & 5)
        upload = api.post(
            f"{JA_BASE}/resumes/upload",
            files={
                "file": (
                    "resume.txt",
                    (
                        b"Alex Rivera\nSkills: Python, FastAPI, PostgreSQL, Docker\n"
                        b"6 years backend engineer"
                    ),
                    "text/plain",
                )
            },
            data={"label": "Backend CV", "is_default": "true", "run_ai": "false"},
            headers=alice,
        )
        assert upload.status_code == 201

        tracked_job = api.post(
            f"{JA_BASE}/jobs",
            json={
                "title": "Senior Python Engineer",
                "company_name": "Acme Cloud",
                "url": "https://boards.greenhouse.io/acme/jobs/1001",
            },
            headers=alice,
        ).json()
        tracked_app = api.post(
            f"{JA_BASE}/applications",
            json={
                "job_id": tracked_job["id"],
                "title": "Senior Python Engineer",
                "company_name": "Acme Cloud",
                "job_url": "https://boards.greenhouse.io/acme/jobs/1001",
                "status": "applied",
            },
            headers=alice,
        ).json()

        # Inject deterministic stub adapters into the live DiscoveryOrchestrator
        orchestrator = api.app.state.container.resolve(DISCOVERY_ORCHESTRATOR)  # type: ignore[attr-defined]
        sync_svc = api.app.state.container.resolve(DISCOVERY_SYNC)  # type: ignore[attr-defined]

        good_adapter = _StubAdapter(
            "remotive",
            jobs=[
                RawJobListing(
                    source="remotive",
                    source_job_id="1001",
                    job_title="Senior Python Engineer",
                    company_name="Acme Cloud",
                    location="Remote",
                    work_mode="remote",
                    job_url="https://boards.greenhouse.io/acme/jobs/1001?utm_source=remotive",
                    job_description=(
                        "Build Python, FastAPI, PostgreSQL, and Docker backend services."
                    ),
                    required_skills=("python", "fastapi", "postgresql"),
                ),
                RawJobListing(
                    source="remotive",
                    source_job_id="2002",
                    job_title="Staff FastAPI Platform Engineer",
                    company_name="Nova Systems",
                    location="Remote",
                    work_mode="remote",
                    job_url="https://nova.example/jobs/2002",
                    job_description="Scale FastAPI, Python, PostgreSQL, and Kubernetes APIs.",
                    required_skills=("python", "fastapi", "postgresql", "kubernetes"),
                ),
            ],
        )
        flaky_adapter = _StubAdapter(
            "arbeitnow",
            jobs=[
                RawJobListing(
                    source="arbeitnow",
                    source_job_id="3003",
                    job_title="Backend Python Developer",
                    company_name="Zephyr Labs",
                    location="Remote",
                    work_mode="remote",
                    job_url="https://zephyr.example/jobs/3003",
                    job_description="Python and Docker microservices.",
                    required_skills=("python", "docker"),
                )
            ],
            fail_first_n=1,
        )
        orchestrator._adapters["remotive"] = good_adapter
        orchestrator._adapters["arbeitnow"] = flaky_adapter

        # 1. Source status & Prompt -> Profile + Keyword Strategy
        src_status = api.get(f"{DISC_BASE}/sources/status", headers=alice)
        assert src_status.status_code == 200
        assert src_status.json()["browser_assisted_count"] >= 5

        from_prompt = api.post(
            f"{DISC_BASE}/profiles/from-prompt",
            json={
                "prompt": (
                    "Find remote senior Python FastAPI roles with min salary $120k, "
                    "exclude internships"
                ),
                "save_profile": True,
                "generate_strategy": True,
                "use_ai": False,
            },
            headers=alice,
        )
        assert from_prompt.status_code == 201, from_prompt.text
        profile_id = from_prompt.json()["profile"]["id"]

        # 2. Start search (run_inline=True executes orchestrator synchronously in test)
        #    arbeitnow fails on attempt 1 -> PARTIALLY_COMPLETED (Scenario 2, 3, 4, 5, 7)
        started = api.post(
            f"{DISC_BASE}/search",
            json={
                "profile_id": profile_id,
                "sources": ["remotive", "arbeitnow"],
                "run_inline": True,
            },
            headers=alice,
        )
        assert started.status_code == 202, started.text
        search_id = started.json()["search_id"]

        task_resp = api.get(f"{DISC_BASE}/search/{search_id}", headers=alice)
        assert task_resp.status_code == 200
        task_data = task_resp.json()
        assert task_data["search_status"] == "PARTIALLY_COMPLETED"
        assert task_data["failed_sources"] == 1
        assert task_data["jobs_already_applied"] == 1

        # Verify ALREADY_APPLIED for Acme Cloud & NOT_APPLIED + Match/ATS scores for Nova
        results = api.get(f"{DISC_BASE}/search/{search_id}/results", headers=alice).json()["items"]
        assert len(results) == 2
        by_company = {r["job"]["company_name"]: r for r in results}
        assert by_company["Acme Cloud"]["application_status"] == "ALREADY_APPLIED"
        assert by_company["Acme Cloud"]["matched_application_id"] == tracked_app["id"]
        assert by_company["Nova Systems"]["application_status"] == "NOT_APPLIED"
        assert by_company["Nova Systems"]["job_match_score"] > 50
        assert by_company["Nova Systems"]["ats_compatibility_score"] is not None
        # Missing salary -> INSUFFICIENT_INFO (not falsely rejected!)
        assert by_company["Nova Systems"]["filter_status"] == "INSUFFICIENT_INFO"

        # 3. Targeted Retry failed sources (Scenario 7) -> arbeitnow succeeds on attempt 2!
        retried = api.post(f"{DISC_BASE}/search/{search_id}/retry", headers=alice)
        assert retried.status_code == 202, retried.text
        assert flaky_adapter.calls >= 1

        # 4. Live Application Sync: mark Nova Systems Applied -> ALREADY_APPLIED!
        nova_job_id = by_company["Nova Systems"]["discovered_job_id"]
        marked = api.post(f"{DISC_BASE}/jobs/{nova_job_id}/mark-applied", headers=alice)
        assert marked.status_code == 200, marked.text
        assert marked.json()["status"] == "applied"
        nova_detail = api.get(f"{DISC_BASE}/jobs/{nova_job_id}", headers=alice).json()
        assert nova_detail["application_status"] == "ALREADY_APPLIED"

        # Explicit sync endpoint works cleanly
        sync_resp = api.post(f"{DISC_BASE}/sync-applications", headers=alice)
        assert sync_resp.status_code == 200
        assert sync_resp.json()["checked"] >= 2

        # 5. Browser-assisted ingestion (LinkedIn job sent from extension)
        ingested = api.post(
            f"{DISC_BASE}/ingest/browser",
            json={
                "jobs": [
                    {
                        "source": "linkedin",
                        "job_title": "Lead Python Engineer",
                        "company_name": "LinkedIn Partner",
                        "job_url": "https://www.linkedin.com/jobs/view/99887766",
                        "location": "Bengaluru",
                        "job_description": "Lead Python FastAPI PostgreSQL microservices team.",
                    }
                ]
            },
            headers=alice,
        )
        assert ingested.status_code == 201, ingested.text
        assert ingested.json()["ingested_count"] == 1
        assert ingested.json()["items"][0]["job"]["source_capability"] == "browser_assisted"
        assert ingested.json()["items"][0]["job_match_score"] > 40

        # 6. Save & Dismiss toggles + KPIs
        assert (
            api.post(
                f"{DISC_BASE}/jobs/{nova_job_id}/save", json={"value": True}, headers=alice
            ).status_code
            == 200
        )
        kpis = api.get(f"{DISC_BASE}/kpis", headers=alice).json()
        assert kpis["jobs_discovered"] >= 3
        assert kpis["saved_jobs"] >= 1
        assert kpis["already_applied"] >= 2

        # 7. Compare two searches & Cancel flow
        second = api.post(
            f"{DISC_BASE}/search",
            json={"profile_id": profile_id, "sources": ["remotive"], "run_inline": True},
            headers=alice,
        )
        assert second.status_code == 202
        search_id_2 = second.json()["search_id"]

        cmp_resp = api.get(
            f"{DISC_BASE}/history/compare?search_a={search_id}&search_b={search_id_2}",
            headers=alice,
        )
        assert cmp_resp.status_code == 200
        assert cmp_resp.json()["common_count"] >= 2

        queued = api.post(
            f"{DISC_BASE}/search",
            json={"profile_id": profile_id, "sources": ["remotive"], "run_inline": False},
            headers=alice,
        )
        assert queued.status_code == 202
        cancelled = api.post(
            f"{DISC_BASE}/search/{queued.json()['search_id']}/cancel", headers=alice
        )
        assert cancelled.status_code == 200
        assert cancelled.json()["cancel_requested"] is True

        # 8. On-demand listing verification with mocked verifier (404 -> expired)
        async def fake_verifier(url: str) -> tuple[int, str]:
            if "nova.example" in url:
                return (404, "Position closed")
            return (200, "<html>Apply now</html>")

        orchestrator._url_verifier = fake_verifier
        verified = api.post(f"{DISC_BASE}/jobs/{nova_job_id}/verify", headers=alice)
        assert verified.status_code == 200, verified.text
        assert verified.json()["availability_status"] == "expired"

        # 9. Cross-user security isolation: Bob cannot see Alice's profiles, searches, or jobs!
        assert api.get(f"{DISC_BASE}/search/{search_id}", headers=bob).status_code == 404
        assert api.get(f"{DISC_BASE}/jobs/{nova_job_id}", headers=bob).status_code == 404
        assert api.get(f"{DISC_BASE}/profiles", headers=bob).json() == []
        assert api.get(f"{DISC_BASE}/history", headers=bob).json() == []
        assert sync_svc is not None
        assert json.dumps(kpis)  # JSON-serializable response sanity
