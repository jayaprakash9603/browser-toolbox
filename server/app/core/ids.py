"""Time-ordered identifiers. Stored as CHAR(36) so MySQL and SQLite agree on ordering and format."""

from __future__ import annotations

import secrets
import time
import uuid

_MAX_MS = (1 << 48) - 1


def uuid7(unix_ms: int | None = None) -> uuid.UUID:
    """RFC 9562 version 7 UUID: 48-bit Unix milliseconds, then random bits."""
    ms = time.time_ns() // 1_000_000 if unix_ms is None else unix_ms
    if not 0 <= ms <= _MAX_MS:
        raise ValueError("timestamp out of range for UUIDv7")
    rand_a = secrets.randbits(12)
    rand_b = secrets.randbits(62)
    value = (ms << 80) | (0x7 << 76) | (rand_a << 64) | (0b10 << 62) | rand_b
    return uuid.UUID(int=value)


def new_id() -> str:
    return str(uuid7())
