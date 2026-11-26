"""Spreadsheet formula neutralization and URL safety (pure domain)."""

from __future__ import annotations

from urllib.parse import urlparse

_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def neutralize_cell(value: object) -> str:
    """Convert to a spreadsheet-safe string, neutralizing CSV/Excel formula injection."""
    if value is None:
        return ""
    text = str(value).strip()
    if not text:
        return ""
    if text[0] in _FORMULA_PREFIXES:
        return f"'{text}"
    return text


def safe_http_url(url: object) -> str | None:
    """Return the URL only if it uses http or https; otherwise None."""
    if not url:
        return None
    raw = str(url).strip()
    if not raw or raw[0] in _FORMULA_PREFIXES:
        return None
    try:
        parsed = urlparse(raw)
    except ValueError:
        return None
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    return raw
