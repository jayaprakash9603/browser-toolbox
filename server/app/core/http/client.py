from __future__ import annotations

import ipaddress

from fastapi import Request

from app.core.container import Container, ServiceKey
from app.core.http.problems import too_many_requests
from app.core.security.ratelimit import RateLimiter
from app.core.security.tokens import TokenHasher

RATE_LIMITER = ServiceKey[RateLimiter]("core.rate_limiter")
TOKEN_HASHER = ServiceKey[TokenHasher]("core.token_hasher")


def client_ip(request: Request) -> str:
    """The caller's address. X-Forwarded-For is honoured only from configured trusted proxies."""
    peer = request.client.host if request.client else "unknown"
    trusted: list[str] = request.app.state.settings.http.trusted_proxies
    if not trusted or peer not in trusted:
        return peer
    forwarded = request.headers.get("x-forwarded-for", "")
    for candidate in reversed([part.strip() for part in forwarded.split(",") if part.strip()]):
        if candidate in trusted:
            continue
        try:
            ipaddress.ip_address(candidate)
        except ValueError:
            break
        return candidate
    return peer


def fingerprint(request: Request, value: str, *, purpose: str) -> str:
    container: Container = request.app.state.container
    return container.resolve(TOKEN_HASHER).fingerprint(value.lower(), purpose=purpose)


async def enforce_rate(
    request: Request, bucket: str, key: str, *, limit: int, window_s: int
) -> None:
    container: Container = request.app.state.container
    decision = await container.resolve(RATE_LIMITER).hit(
        f"{bucket}:{key}", limit=limit, window_s=window_s
    )
    if not decision.allowed:
        raise too_many_requests(decision.retry_after_s)
