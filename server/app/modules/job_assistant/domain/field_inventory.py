"""Field inventory: definitions only (pure).

The inventory records what a field is, never what the candidate typed. Entries are cut
down to an allowlist of keys, and sensitive or demographic fields are dropped entirely.
No value, typed text, option text or file content is ever kept.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from typing import Any

ALLOWED_KEYS = frozenset(
    {
        "key",
        "category",
        "fieldType",
        "label",
        "required",
        "populated",
        "autocomplete",
        "optionCount",
    }
)
MAX_FIELDS = 400
MAX_TEXT = 120

# Field types and categories that are never stored, whatever their label says.
EXCLUDED_FIELD_TYPES = frozenset({"password", "hidden", "file", "otp", "token"})
EXCLUDED_CATEGORIES = frozenset(
    {"demographic", "eeoc", "compliance", "password", "identifier", "financial", "secret"}
)

# Labels, names and keys that mark a sensitive or demographic question.
SENSITIVE_RE = re.compile(
    r"password|passwd|\botp\b|one.?time|\btoken\b|secret|\bssn\b|social security|passport|"
    r"\btax\b|\bbank\b|\biban\b|routing|account number|\bcard\b|\bcvv\b|"
    r"\bgender\b|\bsex\b|\brace\b|ethnic|veteran|disabilit|sexual orientation|pronoun|"
    r"date of birth|\bdob\b|\bage\b|religion|\beeoc\b|demographic|self.?identif|"
    r"salary|compensation|\bnational id\b|government id",
    re.IGNORECASE,
)


def _text(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    return value.strip()[:MAX_TEXT]


def is_excluded(entry: Mapping[str, Any]) -> bool:
    field_type = str(entry.get("fieldType") or "").lower()
    category = str(entry.get("category") or "").lower()
    if field_type in EXCLUDED_FIELD_TYPES or category in EXCLUDED_CATEGORIES:
        return True
    haystack = " ".join(str(entry.get(k) or "") for k in ("key", "label", "fieldType", "category"))
    return SENSITIVE_RE.search(haystack) is not None


def sanitize_field_inventory(entries: Iterable[object]) -> tuple[list[dict[str, Any]], int]:
    """Returns (kept definitions, number dropped). Only allowlisted keys survive."""
    kept: list[dict[str, Any]] = []
    dropped = 0
    for raw in entries:
        if len(kept) >= MAX_FIELDS:
            dropped += 1
            continue
        if not isinstance(raw, Mapping) or is_excluded(raw):
            dropped += 1
            continue
        clean: dict[str, Any] = {}
        for key in ALLOWED_KEYS:
            if key not in raw:
                continue
            value = raw[key]
            if key in {"key", "label", "fieldType", "category", "autocomplete"}:
                text = _text(value)
                if text is not None:
                    clean[key] = text
            elif (key in {"required", "populated"} and isinstance(value, bool)) or (
                key == "optionCount"
                and isinstance(value, int)
                and not isinstance(value, bool)
                and 0 <= value <= 10_000
            ):
                clean[key] = value
        if clean:
            kept.append(clean)
    return kept, dropped
