from __future__ import annotations

import base64
import os
import re
from dataclasses import dataclass

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_KID = re.compile(r"^[A-Za-z0-9_-]{1,32}$")
VERSION = "v1"


def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def _b64d(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


class DecryptionError(Exception):
    pass


@dataclass(frozen=True, slots=True)
class _Key:
    kid: str
    cipher: AESGCM


class KeyRing:
    """AES-256-GCM with key ids. Ciphertexts look like `v1.<kid>.<nonce>.<ciphertext>`; the
    first key encrypts, every listed key decrypts, so rotation is add-new-first then re-encrypt.
    Callers bind ciphertexts to their row with `aad` (e.g. `email_account:<id>`)."""

    def __init__(self, keys: list[tuple[str, bytes]]) -> None:
        if not keys:
            raise ValueError("at least one encryption key is required")
        parsed: list[_Key] = []
        for kid, raw in keys:
            if not _KID.match(kid):
                raise ValueError(f"invalid key id {kid!r}")
            if len(raw) != 32:
                raise ValueError(f"key {kid} must be 32 bytes")
            parsed.append(_Key(kid, AESGCM(raw)))
        self._keys = {key.kid: key for key in parsed}
        self._primary = parsed[0]

    @classmethod
    def parse(cls, spec: str) -> KeyRing:
        keys: list[tuple[str, bytes]] = []
        for entry in (part.strip() for part in spec.split(",")):
            if not entry:
                continue
            kid, _, encoded = entry.partition(":")
            try:
                keys.append((kid, _b64d(encoded)))
            except (ValueError, TypeError) as error:
                raise ValueError(f"key {kid} is not base64url") from error
        return cls(keys)

    @property
    def primary_kid(self) -> str:
        return self._primary.kid

    def encrypt(self, plaintext: bytes, *, aad: str = "") -> str:
        nonce = os.urandom(12)
        sealed = self._primary.cipher.encrypt(nonce, plaintext, aad.encode())
        return ".".join((VERSION, self._primary.kid, _b64e(nonce), _b64e(sealed)))

    def decrypt(self, token: str, *, aad: str = "") -> bytes:
        parts = token.split(".")
        if len(parts) != 4 or parts[0] != VERSION:
            raise DecryptionError("unrecognized ciphertext format")
        key = self._keys.get(parts[1])
        if key is None:
            raise DecryptionError(f"unknown key id {parts[1]!r}")
        try:
            return key.cipher.decrypt(_b64d(parts[2]), _b64d(parts[3]), aad.encode())
        except (InvalidTag, ValueError) as error:
            raise DecryptionError("ciphertext failed authentication") from error

    def encrypt_text(self, plaintext: str, *, aad: str = "") -> str:
        return self.encrypt(plaintext.encode(), aad=aad)

    def decrypt_text(self, token: str, *, aad: str = "") -> str:
        return self.decrypt(token, aad=aad).decode()

    def needs_rotation(self, token: str) -> bool:
        parts = token.split(".")
        return len(parts) == 4 and parts[1] != self._primary.kid
