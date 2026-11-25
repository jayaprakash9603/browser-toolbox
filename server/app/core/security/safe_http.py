"""Outbound HTTP for any user-influenced URL (job sources, careers pages, OAuth discovery).

Only http(s) on allowlisted ports; every hop of a redirect chain is re-resolved and every
address must be public (no loopback, private, link-local, CGNAT or cloud metadata ranges). The
connection is pinned to the validated address so DNS rebinding cannot swap it afterwards.
Responses are size-capped, cookies are never kept and credentials never cross hosts."""

from __future__ import annotations

import asyncio
import ipaddress
import json
import socket
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import Any
from urllib.parse import SplitResult, urljoin, urlsplit, urlunsplit

import httpx

Resolver = Callable[[str, int], Awaitable[list[str]]]

_EXTRA_BLOCKED = tuple(
    ipaddress.ip_network(network)
    for network in (
        "0.0.0.0/8",
        "100.64.0.0/10",
        "192.0.0.0/24",
        "198.18.0.0/15",
        "64:ff9b::/96",
        "fd00:ec2::254/128",
    )
)
_DEFAULT_PORTS = {"http": 80, "https": 443}


class BlockedDestination(Exception):
    pass


class ResponseTooLarge(Exception):
    pass


def is_public_address(address: str) -> bool:
    ip: ipaddress.IPv4Address | ipaddress.IPv6Address = ipaddress.ip_address(address)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    if (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
        or not ip.is_global
    ):
        return False
    return not any(ip.version == net.version and ip in net for net in _EXTRA_BLOCKED)


async def system_resolver(host: str, port: int) -> list[str]:
    loop = asyncio.get_running_loop()
    infos = await loop.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    return sorted({str(info[4][0]) for info in infos})


@dataclass(frozen=True, slots=True)
class SafeHttpPolicy:
    allowed_schemes: frozenset[str] = frozenset({"https", "http"})
    allowed_ports: frozenset[int] = frozenset({80, 443})
    max_redirects: int = 3
    max_bytes: int = 2_000_000
    timeout_s: float = 10.0
    allowed_content_types: tuple[str, ...] | None = None
    # Exact hostnames, or ".example.com" for a domain and its subdomains. None allows any.
    allowed_hosts: frozenset[str] | None = None
    user_agent: str = "BrowserToolbox/1.0 (self-hosted)"


@dataclass(frozen=True, slots=True)
class SafeResponse:
    status_code: int
    url: str
    headers: Mapping[str, str]
    content: bytes

    @property
    def content_type(self) -> str:
        return self.headers.get("content-type", "").split(";", 1)[0].strip().lower()

    def text(self) -> str:
        return self.content.decode("utf-8", errors="replace")

    def json(self) -> Any:
        return json.loads(self.content)


def _host_allowed(host: str, allowed: frozenset[str]) -> bool:
    host = host.lower().rstrip(".")
    return any(
        host == entry or (entry.startswith(".") and (host.endswith(entry) or host == entry[1:]))
        for entry in allowed
    )


class SafeHttpClient:
    def __init__(
        self,
        policy: SafeHttpPolicy | None = None,
        *,
        resolver: Resolver = system_resolver,
        pin_dns: bool = True,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.policy = policy or SafeHttpPolicy()
        self._resolver = resolver
        self._pin = pin_dns
        self._client = httpx.AsyncClient(
            follow_redirects=False,
            timeout=self.policy.timeout_s,
            transport=transport,
            trust_env=False,
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def validate(self, url: str) -> tuple[SplitResult, str]:
        parts = urlsplit(url)
        scheme = parts.scheme.lower()
        if scheme not in self.policy.allowed_schemes:
            raise BlockedDestination(f"scheme {scheme or '(none)'} is not allowed")
        if parts.username or parts.password:
            raise BlockedDestination("credentials in URLs are not allowed")
        host = parts.hostname
        if not host:
            raise BlockedDestination("URL has no host")
        try:
            port = parts.port or _DEFAULT_PORTS[scheme]
        except ValueError as error:
            raise BlockedDestination("invalid port") from error
        if port not in self.policy.allowed_ports:
            raise BlockedDestination(f"port {port} is not allowed")
        if self.policy.allowed_hosts is not None and not _host_allowed(
            host, self.policy.allowed_hosts
        ):
            raise BlockedDestination(f"host {host} is not on the allowlist")
        try:
            ipaddress.ip_address(host)
            addresses = [host]
        except ValueError:
            try:
                addresses = await self._resolver(host, port)
            except OSError as error:
                raise BlockedDestination(f"cannot resolve {host}") from error
        if not addresses:
            raise BlockedDestination(f"cannot resolve {host}")
        if not all(is_public_address(address) for address in addresses):
            raise BlockedDestination(f"{host} resolves to a non-public address")
        return parts, addresses[0]

    async def get(self, url: str, *, headers: Mapping[str, str] | None = None) -> SafeResponse:
        return await self.request("GET", url, headers=headers)

    async def request(
        self,
        method: str,
        url: str,
        *,
        headers: Mapping[str, str] | None = None,
        content: bytes | None = None,
        json_body: Any = None,
    ) -> SafeResponse:
        current = url
        origin_host = urlsplit(url).hostname
        for _ in range(self.policy.max_redirects + 1):
            parts, address = await self.validate(current)
            request_headers = {"User-Agent": self.policy.user_agent, **(headers or {})}
            if parts.hostname != origin_host:
                request_headers.pop("Authorization", None)
                request_headers.pop("authorization", None)
            target = current
            extensions: dict[str, Any] = {}
            if self._pin:
                literal = f"[{address}]" if ":" in address else address
                netloc = f"{literal}:{parts.port}" if parts.port else literal
                target = urlunsplit((parts.scheme, netloc, parts.path or "/", parts.query, ""))
                request_headers["Host"] = parts.netloc
                if parts.scheme == "https" and parts.hostname:
                    extensions["sni_hostname"] = parts.hostname
            request = self._client.build_request(
                method,
                target,
                headers=request_headers,
                content=content,
                json=json_body,
                extensions=extensions,
            )
            response = await self._client.send(request, stream=True)
            self._client.cookies.clear()
            try:
                if response.is_redirect:
                    location = response.headers.get("location")
                    if not location:
                        raise BlockedDestination("redirect without a location")
                    current = urljoin(current, location)
                    if response.status_code in (301, 302, 303) and method != "HEAD":
                        method, content, json_body = "GET", None, None
                    continue
                return SafeResponse(
                    status_code=response.status_code,
                    url=current,
                    headers=dict(response.headers),
                    content=await self._read(response),
                )
            finally:
                await response.aclose()
        raise BlockedDestination("too many redirects")

    async def _read(self, response: httpx.Response) -> bytes:
        allowed = self.policy.allowed_content_types
        content_type = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if allowed is not None and response.is_success and content_type not in allowed:
            raise BlockedDestination(f"content type {content_type or '(none)'} is not allowed")
        declared = response.headers.get("content-length")
        if declared and declared.isdigit() and int(declared) > self.policy.max_bytes:
            raise ResponseTooLarge(f"response is larger than {self.policy.max_bytes} bytes")
        chunks: list[bytes] = []
        size = 0
        async for chunk in response.aiter_bytes():
            size += len(chunk)
            if size > self.policy.max_bytes:
                raise ResponseTooLarge(f"response is larger than {self.policy.max_bytes} bytes")
            chunks.append(chunk)
        return b"".join(chunks)
