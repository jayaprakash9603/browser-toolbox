from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import jwt

from app.core.clock import Clock, utcnow
from app.core.ids import new_id

AUDIENCE = "bt-api"
ALGORITHM = "HS256"


class TokenInvalid(Exception):
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True, slots=True)
class AccessClaims:
    user_id: str
    session_id: str
    roles: tuple[str, ...]
    verified: bool
    must_change_password: bool
    perm_version: int
    expires_at: datetime
    token_id: str


class JwtCodec:
    """Short-lived HS256 access tokens and step-up tokens. Refresh tokens are opaque random
    strings stored hashed, never JWTs."""

    def __init__(
        self, secret: str, *, issuer: str, access_ttl_s: int, clock: Clock = utcnow
    ) -> None:
        if len(secret) < 32:
            raise ValueError("jwt secret must be at least 32 characters")
        self._secret = secret
        self._issuer = issuer
        self._ttl = timedelta(seconds=access_ttl_s)
        self._clock = clock

    @property
    def access_ttl_s(self) -> int:
        return int(self._ttl.total_seconds())

    def _encode(self, claims: dict[str, object], ttl: timedelta) -> tuple[str, datetime]:
        now = self._clock()
        expires = now + ttl
        payload = {
            **claims,
            "iss": self._issuer,
            "aud": AUDIENCE,
            "iat": int(now.timestamp()),
            "exp": int(expires.timestamp()),
            "jti": new_id(),
        }
        return jwt.encode(payload, self._secret, algorithm=ALGORITHM), expires

    def _decode(self, token: str, expected_type: str) -> dict[str, object]:
        try:
            payload: dict[str, object] = jwt.decode(
                token,
                self._secret,
                algorithms=[ALGORITHM],
                audience=AUDIENCE,
                issuer=self._issuer,
                options={"require": ["exp", "iat", "sub", "typ", "jti"]},
                leeway=5,
            )
        except jwt.ExpiredSignatureError as error:
            raise TokenInvalid("expired") from error
        except jwt.PyJWTError as error:
            raise TokenInvalid("invalid") from error
        if payload.get("typ") != expected_type:
            raise TokenInvalid("wrong_type")
        return payload

    def issue_access(
        self,
        *,
        user_id: str,
        session_id: str,
        roles: tuple[str, ...],
        verified: bool,
        must_change_password: bool,
        perm_version: int,
    ) -> tuple[str, datetime]:
        return self._encode(
            {
                "sub": user_id,
                "sid": session_id,
                "typ": "access",
                "roles": list(roles),
                "ver": verified,
                "mcp": must_change_password,
                "pv": perm_version,
            },
            self._ttl,
        )

    def decode_access(self, token: str) -> AccessClaims:
        payload = self._decode(token, "access")
        roles = payload.get("roles")
        exp = payload.get("exp")
        perm_version = payload.get("pv")
        return AccessClaims(
            user_id=str(payload["sub"]),
            session_id=str(payload.get("sid", "")),
            roles=tuple(str(role) for role in roles) if isinstance(roles, list) else (),
            verified=payload.get("ver") is True,
            must_change_password=payload.get("mcp") is True,
            perm_version=perm_version if isinstance(perm_version, int) else 0,
            expires_at=datetime.fromtimestamp(exp if isinstance(exp, int) else 0, tz=UTC),
            token_id=str(payload["jti"]),
        )

    def issue_step_up(self, *, user_id: str, session_id: str, ttl_s: int) -> tuple[str, datetime]:
        return self._encode(
            {"sub": user_id, "sid": session_id, "typ": "step_up"}, timedelta(seconds=ttl_s)
        )

    def decode_step_up(self, token: str) -> tuple[str, str]:
        payload = self._decode(token, "step_up")
        return str(payload["sub"]), str(payload.get("sid", ""))

    def unverified_subject(self, token: str) -> str | None:
        """Signature-checked subject without expiry checks, for idempotency scoping only."""
        try:
            payload = jwt.decode(
                token,
                self._secret,
                algorithms=[ALGORITHM],
                audience=AUDIENCE,
                issuer=self._issuer,
                options={"verify_exp": False},
            )
        except jwt.PyJWTError:
            return None
        subject = payload.get("sub")
        return subject if isinstance(subject, str) else None
