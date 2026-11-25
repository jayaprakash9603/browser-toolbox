"""Secret detection and redaction for logs, AI prompts, chat context and streamed output.

The scanner combines provider token formats, credential shapes (private keys, connection
strings, auth headers, `password=` assignments), exact configured secrets in raw, URL-encoded,
base64 and hex forms, and one level of base64 decoding. `StreamingRedactor` holds back a short
lookback window so a secret split across streamed chunks is still caught before emission."""

from __future__ import annotations

import base64
import binascii
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any
from urllib.parse import quote

REDACTED = "[REDACTED]"


@dataclass(frozen=True, slots=True)
class Detector:
    name: str
    pattern: re.Pattern[str]
    # Capture group holding the secret; 0 redacts the whole match.
    group: int = 0


def _d(name: str, pattern: str, group: int = 0, flags: int = 0) -> Detector:
    return Detector(name, re.compile(pattern, flags), group)


DETECTORS: tuple[Detector, ...] = (
    _d(
        "private_key",
        r"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]*?"
        r"-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----",
    ),
    _d("aws_access_key", r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"),
    _d(
        "aws_secret_key",
        r"(?i)aws.{0,20}secret.{0,20}?['\"=:\s]{1,4}([A-Za-z0-9/+=]{40})\b",
        1,
    ),
    _d("github_token", r"\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{22,255})\b"),
    _d("gitlab_token", r"\bglpat-[A-Za-z0-9_-]{20,}\b"),
    _d("slack_token", r"\bxox[abposr]-[A-Za-z0-9-]{10,}\b"),
    _d("slack_webhook", r"https://hooks\.slack\.com/services/[A-Za-z0-9/_-]+"),
    _d("stripe_key", r"\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b"),
    _d("google_api_key", r"\bAIza[0-9A-Za-z_-]{35}\b"),
    _d("anthropic_key", r"\bsk-ant-[A-Za-z0-9_-]{20,}"),
    _d("openai_key", r"\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}"),
    _d("sendgrid_key", r"\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b"),
    _d("npm_token", r"\bnpm_[A-Za-z0-9]{36}\b"),
    _d("twilio_key", r"\bSK[0-9a-fA-F]{32}\b"),
    _d("azure_storage_key", r"(?i)AccountKey=([A-Za-z0-9+/=]{40,})", 1),
    _d("jwt", r"\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}"),
    _d(
        "connection_string",
        r"\b[a-zA-Z][a-zA-Z0-9+.-]{1,20}://[^\s:/@'\"]+:([^\s@/'\"]{3,})@[^\s'\"]+",
        1,
    ),
    _d("authorization_header", r"(?i)\bauthorization\s*[:=]\s*(?:bearer|basic|token)\s+\S+"),
    _d("bearer_token", r"(?i)\bbearer\s+([A-Za-z0-9._~+/-]{20,}=*)", 1),
    _d("cookie_header", r"(?i)\b(?:set-)?cookie\s*:\s*[^\r\n]+"),
    _d(
        "assigned_secret",
        r"(?i)\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|"
        r"client[_-]?secret|private[_-]?key)\b[\"']?\s*[:=]\s*[\"']?([^\s\"',;]{6,})",
        1,
    ),
)

_BASE64_BLOB = re.compile(r"[A-Za-z0-9+/_-]{24,}={0,2}")
_PRIVATE_KEY_OPEN = re.compile(r"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----")
_PRIVATE_KEY_CLOSE = re.compile(r"-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----")


@dataclass(frozen=True, slots=True)
class Finding:
    detector: str
    start: int
    end: int


def _encodings(secret: str) -> set[str]:
    raw = secret.encode()
    forms = {
        secret,
        quote(secret, safe=""),
        base64.b64encode(raw).decode(),
        base64.b64encode(raw).decode().rstrip("="),
        base64.urlsafe_b64encode(raw).decode().rstrip("="),
        raw.hex(),
    }
    return {form for form in forms if len(form) >= 8}


class SecretScanner:
    def __init__(
        self, exact: Iterable[str] = (), detectors: Iterable[Detector] = DETECTORS
    ) -> None:
        self._detectors = tuple(detectors)
        self._exact: set[str] = set()
        for value in exact:
            self.add_exact(value)

    def add_exact(self, value: str) -> None:
        """Registers a known secret (server keys, provider API keys) in all its encodings."""
        if value and len(value) >= 8:
            self._exact.update(_encodings(value))

    def find(self, text: str, *, decode: bool = True) -> list[Finding]:
        findings: list[Finding] = []
        for detector in self._detectors:
            for match in detector.pattern.finditer(text):
                start, end = match.span(detector.group)
                if end > start:
                    findings.append(Finding(detector.name, start, end))
        for secret in self._exact:
            position = text.find(secret)
            while position != -1:
                findings.append(Finding("exact_secret", position, position + len(secret)))
                position = text.find(secret, position + 1)
        if decode:
            for blob in _BASE64_BLOB.finditer(text):
                decoded = _try_decode(blob.group(0))
                if decoded and self.find(decoded, decode=False):
                    findings.append(Finding("encoded_secret", blob.start(), blob.end()))
        return _merge(findings)

    def contains_secret(self, text: str) -> bool:
        return bool(self.find(text))

    def redact(self, text: str) -> tuple[str, list[Finding]]:
        findings = self.find(text)
        if not findings:
            return text, []
        pieces: list[str] = []
        cursor = 0
        for finding in findings:
            pieces.append(text[cursor : finding.start])
            pieces.append(REDACTED)
            cursor = finding.end
        pieces.append(text[cursor:])
        return "".join(pieces), findings

    def redact_value(self, value: Any, deny_fields: frozenset[str] = frozenset()) -> Any:
        """Recursively redacts strings and drops values of deny-listed keys."""
        if isinstance(value, str):
            return self.redact(value)[0]
        if isinstance(value, Mapping):
            return {
                key: REDACTED
                if str(key).lower() in deny_fields
                else self.redact_value(item, deny_fields)
                for key, item in value.items()
            }
        if isinstance(value, list | tuple):
            return [self.redact_value(item, deny_fields) for item in value]
        return value


def _try_decode(blob: str) -> str | None:
    try:
        padded = blob + "=" * (-len(blob) % 4)
        raw = (
            base64.urlsafe_b64decode(padded)
            if "-" in blob or "_" in blob
            else base64.b64decode(padded, validate=True)
        )
    except (binascii.Error, ValueError):
        return None
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        return None
    printable = sum(ch.isprintable() for ch in text)
    return text if text and printable / len(text) > 0.9 else None


def _merge(findings: list[Finding]) -> list[Finding]:
    ordered = sorted(findings, key=lambda f: (f.start, -f.end))
    merged: list[Finding] = []
    for finding in ordered:
        if merged and finding.start < merged[-1].end:
            last = merged[-1]
            merged[-1] = Finding(last.detector, last.start, max(last.end, finding.end))
        else:
            merged.append(finding)
    return merged


class StreamingRedactor:
    """Redacts a token stream. Text is emitted only once it is outside the lookback window and
    no detector match (or unfinished private-key block) straddles the cut."""

    def __init__(self, scanner: SecretScanner, lookback: int = 128) -> None:
        self._scanner = scanner
        self._lookback = lookback
        self._buffer = ""
        self.findings: list[str] = []

    def feed(self, chunk: str) -> str:
        self._buffer += chunk
        cut = max(len(self._buffer) - self._lookback, 0)
        opened = _PRIVATE_KEY_OPEN.search(self._buffer)
        if opened and not _PRIVATE_KEY_CLOSE.search(self._buffer, opened.end()):
            cut = min(cut, opened.start())
        findings = self._scanner.find(self._buffer)
        for finding in findings:
            if finding.start < cut < finding.end:
                cut = finding.start
        return self._emit(cut, findings)

    def flush(self) -> str:
        return self._emit(len(self._buffer), self._scanner.find(self._buffer))

    def _emit(self, cut: int, findings: list[Finding]) -> str:
        if cut <= 0:
            return ""
        head = self._buffer[:cut]
        self._buffer = self._buffer[cut:]
        inside = [f for f in findings if f.end <= cut]
        if not inside:
            return head
        self.findings.extend(f.detector for f in inside)
        pieces: list[str] = []
        cursor = 0
        for finding in inside:
            pieces.append(head[cursor : finding.start])
            pieces.append(REDACTED)
            cursor = finding.end
        pieces.append(head[cursor:])
        return "".join(pieces)
