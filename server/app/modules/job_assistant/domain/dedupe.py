from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from datetime import datetime
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from rapidfuzz import fuzz

_TRACKING_PREFIXES = ("utm_", "fbclid", "gclid", "mc_", "hs_", "trk", "refid", "ebp", "lipi")
_TRACKING_EXACT = frozenset(
    {
        "ref",
        "source",
        "src",
        "campaign",
        "medium",
        "referer",
        "referrer",
        "trackingid",
        "trk",
        "trkinfo",
        "ebp",
        "gh_src",
        "lever-source",
        "lever-origin",
        "iis",
        "iisn",
    }
)
_CORP_SUFFIX_RE = re.compile(
    r"\b(inc\.?|llc\.?|ltd\.?|limited|corp\.?|corporation|pvt\.?|private|plc\.?|gmbh|co\.?|technologies|tech|solutions|systems)\b",
    re.IGNORECASE,
)
_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")


def canonicalize_url(raw_url: str | None) -> str | None:
    if not raw_url:
        return None
    stripped = raw_url.strip()
    if not stripped:
        return None
    parts = urlsplit(stripped)
    if not parts.scheme or not parts.netloc:
        return stripped.lower().rstrip("/")
    kept = [
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=False)
        if k.lower() not in _TRACKING_EXACT
        and not any(k.lower().startswith(prefix) for prefix in _TRACKING_PREFIXES)
    ]
    kept.sort()
    path = parts.path.rstrip("/") or "/"
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), path, urlencode(kept), ""))


def normalize_company(name: str | None) -> str:
    if not name:
        return ""
    cleaned = _CORP_SUFFIX_RE.sub(" ", name.lower())
    return _NON_ALNUM_RE.sub(" ", cleaned).strip()


def normalize_title(title: str | None) -> str:
    if not title:
        return ""
    return _NON_ALNUM_RE.sub(" ", title.lower()).strip()


def extract_domain(raw_url: str | None) -> str | None:
    if not raw_url:
        return None
    parts = urlsplit(raw_url.strip())
    host = (parts.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    return host or None


def compute_dedupe_fingerprint(
    *,
    company_name: str | None,
    job_title: str | None,
    canonical_url: str | None,
    requisition_id: str | None = None,
    external_application_id: str | None = None,
) -> str:
    parts = [
        normalize_company(company_name),
        normalize_title(job_title),
        (canonical_url or "").lower(),
        (requisition_id or "").strip().lower(),
        (external_application_id or "").strip().lower(),
    ]
    raw = "|".join(parts)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:40]


@dataclass(frozen=True, slots=True)
class DedupeCandidate:
    company_name: str | None = None
    company_domain: str | None = None
    job_title: str | None = None
    job_url: str | None = None
    application_url: str | None = None
    external_job_id: str | None = None
    requisition_id: str | None = None
    external_application_id: str | None = None
    portal_name: str | None = None
    created_at: datetime | None = None


def score_duplicate_match(
    incoming: DedupeCandidate, existing: DedupeCandidate
) -> tuple[float, str]:
    """Returns (score in 0..1, strategy_reason) comparing an incoming event to an existing app."""
    if (
        incoming.external_application_id
        and existing.external_application_id
        and incoming.external_application_id.strip().lower()
        == existing.external_application_id.strip().lower()
    ):
        return 1.0, "exact_application_id"

    if (
        incoming.requisition_id
        and existing.requisition_id
        and incoming.requisition_id.strip().lower() == existing.requisition_id.strip().lower()
    ):
        comp_a = normalize_company(incoming.company_name)
        comp_b = normalize_company(existing.company_name)
        if not comp_a or not comp_b or fuzz.ratio(comp_a, comp_b) >= 65:
            return 0.96, "exact_requisition_id"

    if (
        incoming.external_job_id
        and existing.external_job_id
        and incoming.external_job_id.strip().lower() == existing.external_job_id.strip().lower()
        and (
            not incoming.portal_name
            or not existing.portal_name
            or incoming.portal_name.lower() == existing.portal_name.lower()
        )
    ):
        return 0.95, "exact_portal_job_id"

    in_urls = {
        u
        for u in (canonicalize_url(incoming.job_url), canonicalize_url(incoming.application_url))
        if u
    }
    ex_urls = {
        u
        for u in (canonicalize_url(existing.job_url), canonicalize_url(existing.application_url))
        if u
    }
    if in_urls and ex_urls and in_urls.intersection(ex_urls):
        return 0.94, "canonical_url"

    comp_a = normalize_company(incoming.company_name)
    comp_b = normalize_company(existing.company_name)
    title_a = normalize_title(incoming.job_title)
    title_b = normalize_title(existing.job_title)

    if comp_a and comp_b and title_a and title_b:
        comp_sim = fuzz.token_sort_ratio(comp_a, comp_b) / 100.0
        title_sim = fuzz.token_sort_ratio(title_a, title_b) / 100.0
        if comp_sim >= 0.85 and title_sim >= 0.85:
            bonus = 0.0
            if (
                incoming.created_at
                and existing.created_at
                and abs((incoming.created_at - existing.created_at).days) <= 14
            ):
                bonus = 0.04
            return min(0.93, (comp_sim * 0.45 + title_sim * 0.55) + bonus), "fuzzy_company_title"

    if (
        incoming.company_domain
        and existing.company_domain
        and incoming.company_domain.lower() == existing.company_domain.lower()
        and title_a
        and title_b
    ):
        title_sim = fuzz.token_sort_ratio(title_a, title_b) / 100.0
        if title_sim >= 0.85:
            return min(0.90, 0.40 + title_sim * 0.50), "domain_and_title"

    return 0.0, "no_match"
