"""Strip HTML to a bounded plain-text snippet for matching. Never persist raw HTML."""

from __future__ import annotations

import html
import re

_TAG_RE = re.compile(r"<[^>]+>", re.I)
_SCRIPT_RE = re.compile(r"<(script|style)[^>]*>.*?</\1>", re.I | re.S)
_WS_RE = re.compile(r"\s+")


def html_to_text(raw: str | None, *, limit: int = 4000) -> str:
    if not raw:
        return ""
    text = _SCRIPT_RE.sub(" ", raw)
    text = _TAG_RE.sub(" ", text)
    text = html.unescape(text)
    text = _WS_RE.sub(" ", text).strip()
    return text[:limit]


def gmail_permalink(thread_id: str | None, message_id: str | None = None) -> str | None:
    thread = (thread_id or "").strip()
    if not thread:
        return None
    if message_id:
        return (
            "https://mail.google.com/mail/u/0/#inbox/"
            f"{thread}/{message_id.strip()}"
        )
    return f"https://mail.google.com/mail/u/0/#inbox/{thread}"


def targeted_gmail_query(
    *,
    company_name: str | None,
    job_title: str | None,
    newer_than_days: int = 14,
) -> str:
    parts = [f"newer_than:{newer_than_days}d"]
    parts.append('(subject:(application OR applied OR "thank you for applying" OR received))')
    if company_name:
        parts.append(f'"{company_name.replace(chr(34), "")}"')
    if job_title:
        parts.append(f'"{job_title.replace(chr(34), "")}"')
    return " ".join(parts)
