"""Server fetch decision (pure).

The server may fetch a job page itself only when the page is public, canonical and
belongs to a listing host. Anything tied to a session, an application step or a
confirmation is snapshot-only: the browser sends a sanitized snapshot and the server never
refetches it. The SSRF guard itself lives in `app.core.security.safe_http` and is reused
unchanged by the scraper.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

FETCH_SERVER = "SERVER_FETCH"
FETCH_SNAPSHOT_ONLY = "SNAPSHOT_ONLY"

# Query keys that identify a job listing. Everything else is dropped before any fetch.
LISTING_QUERY_KEYS = frozenset(
    {"gh_jid", "jid", "jk", "jobid", "job_id", "reqid", "req_id", "ashby_jid", "currentjobid"}
)

# Query or path keys that carry a session, an auth token or an application step.
SESSION_KEY_RE = re.compile(
    r"^(token|session|sid|auth|jwt|access_token|code|state|ticket|signature|sig|apply|application|step|review|confirm)$",
    re.IGNORECASE,
)
SESSION_PATH_RE = re.compile(
    r"/(apply|application|review|confirmation|confirm|submit|thank-?you|success)(/|$)",
    re.IGNORECASE,
)

# Hosts that serve public listings: ATS board hosts and careers-labelled subdomains.
ATS_HOST_RE = re.compile(
    r"(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com|icims\.com)$",
    re.IGNORECASE,
)
CAREERS_LABEL_RE = re.compile(r"^(careers?|jobs?|join)\.", re.IGNORECASE)


@dataclass(frozen=True, slots=True)
class FetchDecision:
    action: str
    reason: str
    url: str | None = None


def is_listing_host(hostname: str) -> bool:
    host = hostname.lower()
    return ATS_HOST_RE.search(host) is not None or CAREERS_LABEL_RE.match(host) is not None


def decide_fetch(url: str) -> FetchDecision:
    try:
        parts = urlsplit(url)
    except ValueError:
        return FetchDecision(FETCH_SNAPSHOT_ONLY, "unparseable_url")
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return FetchDecision(FETCH_SNAPSHOT_ONLY, "not_http_url")
    if parts.username or parts.password:
        return FetchDecision(FETCH_SNAPSHOT_ONLY, "credentials_in_url")
    if SESSION_PATH_RE.search(parts.path):
        return FetchDecision(FETCH_SNAPSHOT_ONLY, "application_or_confirmation_path")

    pairs = parse_qsl(parts.query, keep_blank_values=False)
    if any(SESSION_KEY_RE.match(key) for key, _ in pairs):
        return FetchDecision(FETCH_SNAPSHOT_ONLY, "session_parameter")
    if not is_listing_host(parts.hostname):
        return FetchDecision(FETCH_SNAPSHOT_ONLY, "not_a_listing_host")

    kept = [(key, value) for key, value in pairs if key.lower() in LISTING_QUERY_KEYS]
    canonical = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(kept), ""))
    return FetchDecision(FETCH_SERVER, "public_listing_host", canonical)
