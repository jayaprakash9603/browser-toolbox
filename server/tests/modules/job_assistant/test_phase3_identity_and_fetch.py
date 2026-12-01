"""Phase 3: server re-scoring parity, fetch decision rule, snapshot-only scrape gate, robots."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from app.modules.job_assistant.adapters.outbound import scraper as scraper_module
from app.modules.job_assistant.domain.fetch_policy import (
    FETCH_SERVER,
    FETCH_SNAPSHOT_ONLY,
    decide_fetch,
)
from app.modules.job_assistant.domain.page_identity import identify_page
from tests.support import client, signed_in

BASE = "/api/v1/ja"
REPO_ROOT = Path(__file__).resolve().parents[4]
GOLDEN = REPO_ROOT / "src" / "core" / "jobDetection" / "rules" / "page_identity_golden.json"


def _golden_cases() -> list[dict[str, Any]]:
    return json.loads(GOLDEN.read_text("utf-8"))["cases"]


@pytest.mark.parametrize("case", _golden_cases(), ids=lambda c: c["name"])
def test_python_identity_matches_the_shared_golden_case(case: dict[str, Any]) -> None:
    result = identify_page(case["input"])
    expected = case["expected"]
    assert result.kind == expected["kind"]
    assert result.score == expected["score"]
    assert result.display_allowed == expected["displayAllowed"]
    assert result.detail_gate == expected["detailGate"]


# ---- fetch decision -----------------------------------------------------------------


def test_public_listing_host_is_fetched_with_only_listing_keys_kept() -> None:
    decision = decide_fetch("https://boards.greenhouse.io/acme/jobs/123?gh_jid=123&utm_source=x")
    assert decision.action == FETCH_SERVER
    assert decision.url == "https://boards.greenhouse.io/acme/jobs/123?gh_jid=123"


def test_session_token_pages_are_never_fetched() -> None:
    assert decide_fetch("https://careers.acme.test/jobs/1?token=abc").action == FETCH_SNAPSHOT_ONLY
    assert (
        decide_fetch("https://careers.acme.test/jobs/1?session=abc").action == FETCH_SNAPSHOT_ONLY
    )


def test_application_review_and_confirmation_paths_are_snapshot_only() -> None:
    for path in ("/apply/1", "/application/review", "/jobs/1/confirmation", "/thank-you"):
        assert decide_fetch(f"https://careers.acme.test{path}").action == FETCH_SNAPSHOT_ONLY, path


def test_non_listing_hosts_and_private_schemes_are_snapshot_only() -> None:
    assert decide_fetch("https://shop.example.test/jobs/1").reason == "not_a_listing_host"
    assert decide_fetch("file:///etc/passwd").action == FETCH_SNAPSHOT_ONLY
    assert decide_fetch("https://user:pass@careers.acme.test/jobs/1").action == FETCH_SNAPSHOT_ONLY


def test_lookalike_host_does_not_pass_as_a_listing_host() -> None:
    # The careers label must lead the hostname; a label inside the name does not count.
    assert decide_fetch("https://acme-careers.evil.example/jobs/1").action == FETCH_SNAPSHOT_ONLY
    assert decide_fetch("https://evil.example/careers/jobs/1").action == FETCH_SNAPSHOT_ONLY


def test_scrape_endpoint_refuses_session_pages_before_any_network_call() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        response = api.post(
            f"{BASE}/scrape",
            json={"url": "https://careers.acme.test/apply/1?token=abc"},
            headers=signed_in(api),
        )
        assert response.status_code == 409, response.text


# ---- re-scoring endpoint -------------------------------------------------------------


def test_rescore_endpoint_returns_the_same_result_as_the_domain() -> None:
    features = {
        "hostLooksCareers": True,
        "title": "Home | Microsoft Careers",
        "headings": ["Win and thrive together"],
        "searchFormWithJobAndLocation": True,
        "careerNavLinkCount": 5,
    }
    with client({"job_assistant": {"enabled": True}}) as api:
        response = api.post(f"{BASE}/page-identity/rescore", json=features, headers=signed_in(api))
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["kind"] == "CAREERS_LANDING"
        assert body["score"] == 80
        assert body["band"] == "PROMPT"
        assert body["displayAllowed"] is True


def test_rescore_rejects_unknown_fields() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        response = api.post(
            f"{BASE}/page-identity/rescore",
            json={"hostLooksCareers": True, "pageText": "full page text is not accepted"},
            headers=signed_in(api),
        )
        assert response.status_code == 422, response.text


# ---- robots.txt (RFC 9309) ------------------------------------------------------------


class _FakeResponse:
    def __init__(self, status_code: int, body: str = "") -> None:
        self.status_code = status_code
        self._body = body

    def text(self) -> str:
        return self._body


class _FakeClient:
    behaviour: Any = None

    def __init__(self, *_args: object, **_kwargs: object) -> None:
        pass

    async def get(self, _url: str) -> _FakeResponse:
        if isinstance(_FakeClient.behaviour, Exception):
            raise _FakeClient.behaviour
        return _FakeResponse(*_FakeClient.behaviour)

    async def aclose(self) -> None:
        return None


def _scraper() -> Any:
    return scraper_module.SafeHttpJobScraper.__new__(scraper_module.SafeHttpJobScraper)


def _configure(scraper: Any) -> None:
    scraper._policy = type("P", (), {"user_agent": "BrowserToolboxJobTracker/1.0"})()
    scraper._robots_cache = {}
    scraper._robots_ttl_s = 3600.0


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("behaviour", "allowed"),
    [
        ((200, "User-agent: *\nDisallow: /private\n"), True),
        ((200, "User-agent: *\nDisallow: /\n"), False),
        ((404, ""), True),
        ((503, ""), False),
        (ConnectionError("unreachable"), False),
    ],
)
async def test_robots_fetch_policy(
    monkeypatch: pytest.MonkeyPatch, behaviour: Any, allowed: bool
) -> None:
    _FakeClient.behaviour = behaviour
    monkeypatch.setattr(scraper_module, "SafeHttpClient", _FakeClient)
    scraper = _scraper()
    _configure(scraper)
    url = "https://careers.acme.test/jobs/1"
    assert await scraper._robots_allows(url) is allowed
