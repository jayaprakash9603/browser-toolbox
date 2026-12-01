from __future__ import annotations

import asyncio
from collections.abc import Sequence

import httpx
import jwt

from app.modules.auth.application.ports import ExternalIdentity
from app.modules.auth.application.service import IdentityRejected

TOKEN_URL = "https://oauth2.googleapis.com/token"  # noqa: S105 - an endpoint, not a secret
JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
ISSUERS = frozenset({"https://accounts.google.com", "accounts.google.com"})


class GoogleIdentityProvider:
    """Authorization-code + PKCE exchange for the extension's `chrome.identity` flow. The client
    secret stays on the server; the extension only ever holds the one-time code."""

    def __init__(
        self,
        *,
        client_id: str,
        client_secret: str,
        redirect_uris: Sequence[str],
        transport: httpx.AsyncBaseTransport | None = None,
        jwks: jwt.PyJWKClient | None = None,
    ) -> None:
        self._client_id = client_id
        self._client_secret = client_secret
        self._redirects = frozenset(redirect_uris)
        self._transport = transport
        self._jwks = jwks or jwt.PyJWKClient(JWKS_URL, cache_keys=True, lifespan=3600)

    async def exchange(
        self, *, code: str, code_verifier: str, redirect_uri: str
    ) -> ExternalIdentity:
        if redirect_uri not in self._redirects:
            raise IdentityRejected("redirect_uri is not allowed")
        async with httpx.AsyncClient(timeout=10.0, transport=self._transport) as client:
            response = await client.post(
                TOKEN_URL,
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "code_verifier": code_verifier,
                    "client_id": self._client_id,
                    "client_secret": self._client_secret,
                    "redirect_uri": redirect_uri,
                },
            )
        if response.status_code != 200:
            raise IdentityRejected("Google did not accept the sign-in code")
        id_token = response.json().get("id_token")
        if not isinstance(id_token, str):
            raise IdentityRejected("Google returned no identity token")
        try:
            key = await asyncio.to_thread(self._jwks.get_signing_key_from_jwt, id_token)
            claims = jwt.decode(
                id_token,
                key.key,
                algorithms=["RS256"],
                audience=self._client_id,
                options={"require": ["iss", "sub", "aud", "exp", "iat"]},
            )
        except jwt.PyJWTError as error:
            raise IdentityRejected("the identity token is invalid") from error
        if claims.get("iss") not in ISSUERS or not isinstance(claims.get("email"), str):
            raise IdentityRejected("the identity token is invalid")
        name = claims.get("name")
        picture = claims.get("picture")
        return ExternalIdentity(
            provider="google",
            subject=str(claims["sub"]),
            email=str(claims["email"]),
            email_verified=claims.get("email_verified") is True,
            name=name if isinstance(name, str) else None,
            picture=picture if isinstance(picture, str) else None,
        )
