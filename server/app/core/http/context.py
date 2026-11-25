from __future__ import annotations

import re
from contextvars import ContextVar, Token

from app.core.ids import new_id

_REQUEST_ID = re.compile(r"^[A-Za-z0-9._:-]{1,64}$")
_request_id: ContextVar[str | None] = ContextVar("bt_request_id", default=None)


def current_request_id() -> str | None:
    return _request_id.get()


def accept_request_id(header: str | None) -> str:
    """Keeps a well-formed caller id for correlation, otherwise issues a fresh one."""
    if header and _REQUEST_ID.match(header):
        return header
    return new_id()


def bind_request_id(value: str) -> Token[str | None]:
    return _request_id.set(value)


def reset_request_id(token: Token[str | None]) -> None:
    _request_id.reset(token)
