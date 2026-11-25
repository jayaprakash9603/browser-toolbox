from __future__ import annotations

import hashlib
import re

KNOWN_SOURCES: frozenset[str] = frozenset({"remotive", "greenhouse_rss", "lever_feed"})

_SPACE = re.compile(r"\s+")


def normalize_listing_title(title: str) -> str:
    return _SPACE.sub(" ", title.strip().lower())


def listing_dedupe_hash(*, source: str, external_id: str, title: str, company: str | None) -> str:
    company_key = (company or "").strip().lower()
    title_key = normalize_listing_title(title)
    payload = f"{source}|{external_id}|{title_key}|{company_key}"
    return hashlib.sha256(payload.encode()).hexdigest()
