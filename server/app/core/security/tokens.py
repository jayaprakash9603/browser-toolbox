from __future__ import annotations

import hashlib
import hmac
import secrets


def new_token(nbytes: int = 32) -> str:
    """A URL-safe random token. 32 bytes = 256 bits of entropy."""
    return secrets.token_urlsafe(nbytes)


class TokenHasher:
    """Stores only keyed hashes of reset, verification, refresh and bootstrap tokens, so a
    database leak does not hand out working tokens."""

    def __init__(self, pepper: str) -> None:
        self._key = hashlib.sha256(pepper.encode()).digest()

    def hash(self, token: str) -> str:
        return hmac.new(self._key, token.encode(), hashlib.sha256).hexdigest()

    def matches(self, token: str, stored_hash: str) -> bool:
        return hmac.compare_digest(self.hash(token), stored_hash)

    def fingerprint(self, value: str, *, purpose: str) -> str:
        """Stable pseudonymous id for IPs, emails and keys in logs and rate limits."""
        message = f"{purpose}\x00{value}".encode()
        return hmac.new(self._key, message, hashlib.sha256).hexdigest()[:32]
