"""Opaque keyset cursors: versioned, signed, expiring and bound to the caller and the exact
filters/sort they were issued for. A tampered, expired or replayed-elsewhere cursor is rejected."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
from datetime import date, datetime, timedelta
from typing import Any

from app.core.clock import Clock, utcnow
from app.core.query.parse import CollectionQuery, QueryError, QueryProblem
from app.core.query.spec import Resource

VERSION = 1


def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def _b64d(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _invalid(
    message: str = "cursor is invalid or expired; restart from the first page",
) -> QueryError:
    return QueryError([QueryProblem("cursor", message)])


class CursorCodec:
    def __init__(self, secret: str, *, ttl_s: int = 3600, clock: Clock = utcnow) -> None:
        self._key = hashlib.sha256(f"cursor\x00{secret}".encode()).digest()
        self._ttl = timedelta(seconds=ttl_s)
        self._clock = clock

    def _sign(self, body: str) -> str:
        return _b64e(hmac.new(self._key, body.encode(), hashlib.sha256).digest()[:18])

    def _caller(self, principal: str) -> str:
        return hmac.new(self._key, principal.encode(), hashlib.sha256).hexdigest()[:16]

    def encode(self, query: CollectionQuery, *, principal: str, values: list[Any]) -> str:
        payload = {
            "v": VERSION,
            "r": query.resource,
            "f": query.fingerprint(),
            "p": self._caller(principal),
            "e": int((self._clock() + self._ttl).timestamp()),
            "k": [_dump(value) for value in values],
        }
        body = _b64e(json.dumps(payload, separators=(",", ":")).encode())
        return f"{body}.{self._sign(body)}"

    def decode(
        self, token: str, query: CollectionQuery, resource: Resource, *, principal: str
    ) -> list[Any]:
        body, _, signature = token.partition(".")
        if not body or not signature or not hmac.compare_digest(signature, self._sign(body)):
            raise _invalid()
        try:
            payload = json.loads(_b64d(body))
        except (ValueError, UnicodeDecodeError) as error:
            raise _invalid() from error
        if not isinstance(payload, dict) or payload.get("v") != VERSION:
            raise _invalid()
        if payload.get("r") != query.resource or payload.get("f") != query.fingerprint():
            raise _invalid("cursor belongs to a different query; restart from the first page")
        if payload.get("p") != self._caller(principal):
            raise _invalid()
        expires = payload.get("e")
        if not isinstance(expires, int) or expires < int(self._clock().timestamp()):
            raise _invalid()
        raw_values = payload.get("k")
        if not isinstance(raw_values, list) or len(raw_values) != len(query.sort):
            raise _invalid()
        return [
            _load(raw, resource.by_name[key.field].kind)
            for raw, key in zip(raw_values, query.sort, strict=True)
        ]


def _dump(value: Any) -> Any:
    if isinstance(value, datetime | date):
        return value.isoformat()
    return value


def _load(raw: Any, kind: str) -> Any:
    if kind == "datetime" and isinstance(raw, str):
        return datetime.fromisoformat(raw)
    if kind == "date" and isinstance(raw, str):
        return date.fromisoformat(raw)
    return raw
