"""Browser-event ingest rules (pure, no I/O).

- A retry key is required. A time-based fallback key can never match a retry, so an
  event without a key is rejected instead of stored.
- The same key with a different payload is a conflict, not a duplicate.
- Confidence values are integers from 0 to 100. Anything else is rejected, so one column
  never mixes two scales.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Mapping
from typing import Any

MAX_IDEMPOTENCY_KEY_LENGTH = 160
_KEY_RE = re.compile(r"^[\x21-\x7e]{8,160}$")  # printable, no spaces or control characters

CONFIDENCE_KEYS = (
    "overallScore",
    "submissionConfidence",
    "portalConfidence",
    "jobIdentityConfidence",
    "intentConfidence",
)


class MissingIdempotencyKey(ValueError):
    """The event has no usable retry key."""


class PayloadConflict(ValueError):
    """The same idempotency key was sent with a different payload."""


class InvalidConfidence(ValueError):
    """A confidence value is outside the 0 to 100 integer scale."""


def require_idempotency_key(raw: object) -> str:
    key = str(raw or "").strip()
    if not key:
        raise MissingIdempotencyKey("idempotencyKey is required")
    if not _KEY_RE.match(key):
        raise MissingIdempotencyKey("idempotencyKey must be 8 to 160 printable characters")
    return key


def payload_hash(payload: Mapping[str, Any]) -> str:
    """Stable hash of the whole payload. Retries send identical bodies, so the hash matches."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def validate_confidence(confidence: Mapping[str, Any] | None) -> None:
    if not confidence:
        return
    for key in CONFIDENCE_KEYS:
        if key not in confidence or confidence[key] is None:
            continue
        value = confidence[key]
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise InvalidConfidence(f"confidence.{key} must be a number")
        if value != value or value < 0 or value > 100:
            raise InvalidConfidence(f"confidence.{key} must be between 0 and 100")
        if float(value) != int(value):
            raise InvalidConfidence(f"confidence.{key} must be an integer score")
