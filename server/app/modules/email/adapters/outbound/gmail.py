"""Real Gmail OAuth 2.0 (PKCE, gmail.readonly) & Gmail History API incremental sync adapter."""

from __future__ import annotations

import base64
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from email.utils import parseaddr, parsedate_to_datetime
from typing import Any
from urllib.parse import urlencode

import httpx
from bs4 import BeautifulSoup
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential

from app.core.clock import utcnow
from app.modules.email.application.ports import OAuthTokenBundle, SyncBatch, SyncMessage

GMAIL_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
GMAIL_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"  # noqa: S105
GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me"
GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"

DEFAULT_JOB_SEARCH_QUERY = (
    "("
    'subject:("application" OR "applied" OR "interview" OR "assessment" OR '
    '"coding challenge" OR "offer" OR "position" OR "role" OR "candidate" OR '
    '"recruiter" OR "hiring" OR "thank you for applying") '
    "OR from:(greenhouse OR lever OR ashbyhq OR workday OR smartrecruiters OR "
    "icims OR jobvite OR bamboohr OR workable OR hackerrank OR codesignal OR codility)"
    ")"
)


class GmailConfigError(RuntimeError):
    """Raised when Gmail OAuth client credentials are not configured."""


class GmailApiError(RuntimeError):
    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code


def _is_retryable_error(exc: BaseException) -> bool:
    if isinstance(exc, (httpx.TimeoutException, httpx.NetworkError)):
        return True
    if isinstance(exc, GmailApiError):
        return exc.status_code in (429, 500, 502, 503, 504)
    return False


def _oauth_error_detail(resp: httpx.Response) -> str:
    """Short, user-visible fragment from Google JSON error bodies."""
    try:
        data = resp.json()
    except ValueError:
        data = None
    if isinstance(data, dict):
        err = data.get("error")
        desc = data.get("error_description")
        if err and desc:
            return f": {err} — {desc}"
        if err:
            return f": {err}"
    text = (resp.text or "").strip().replace("\n", " ")
    return f": {text[:160]}" if text else ""


def _decode_b64url(data: str) -> str:
    if not data:
        return ""
    padded = data + "=" * (-len(data) % 4)
    try:
        return base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8", errors="replace")
    except Exception:
        return ""


def _extract_body_from_payload(payload: dict[str, Any]) -> str:
    mime = str(payload.get("mimeType") or "").lower()
    body = payload.get("body") or {}
    if mime == "text/plain" and body.get("data"):
        return _decode_b64url(str(body["data"]))

    parts = payload.get("parts") or []
    plain_chunks: list[str] = []
    html_chunks: list[str] = []

    def _walk(nodes: list[dict[str, Any]]) -> None:
        for part in nodes:
            part_mime = str(part.get("mimeType") or "").lower()
            part_body = part.get("body") or {}
            if part_mime == "text/plain" and part_body.get("data"):
                plain_chunks.append(_decode_b64url(str(part_body["data"])))
            elif part_mime == "text/html" and part_body.get("data"):
                html_chunks.append(_decode_b64url(str(part_body["data"])))
            if part.get("parts"):
                _walk(part["parts"])

    if parts:
        _walk(parts)

    if plain_chunks:
        return "\n".join(plain_chunks).strip()[:12000]
    if html_chunks:
        soup = BeautifulSoup("\n".join(html_chunks), "html.parser")
        for tag in soup(["script", "style", "noscript"]):
            tag.decompose()
        return soup.get_text(separator="\n", strip=True)[:12000]
    if mime == "text/html" and body.get("data"):
        soup = BeautifulSoup(_decode_b64url(str(body["data"])), "html.parser")
        for tag in soup(["script", "style", "noscript"]):
            tag.decompose()
        return soup.get_text(separator="\n", strip=True)[:12000]
    return ""


def _parse_gmail_message(raw: dict[str, Any]) -> SyncMessage:
    msg_id = str(raw.get("id") or "")
    thread_id = str(raw.get("threadId") or "") or None
    snippet = str(raw.get("snippet") or "")[:600]
    payload = raw.get("payload") or {}
    headers = {
        str(h.get("name") or "").lower(): str(h.get("value") or "")
        for h in (payload.get("headers") or [])
    }
    subject = headers.get("subject", "")[:500]
    sender_name, sender_email = parseaddr(headers.get("from", ""))
    _, recipient_email = parseaddr(headers.get("to", ""))

    received_at: datetime | None = None
    internal_ms = raw.get("internalDate")
    if internal_ms:
        try:
            received_at = datetime.fromtimestamp(int(internal_ms) / 1000.0, tz=UTC)
        except (ValueError, TypeError):
            received_at = None
    if received_at is None and headers.get("date"):
        try:
            dt = parsedate_to_datetime(headers["date"])
            received_at = dt.astimezone(UTC) if dt.tzinfo else dt.replace(tzinfo=UTC)
        except (ValueError, TypeError):
            received_at = None

    body_text = _extract_body_from_payload(payload) or snippet

    return SyncMessage(
        uid=msg_id,
        external_message_id=msg_id,
        thread_id=thread_id,
        sender_name=sender_name or None,
        sender_email=sender_email.lower() if sender_email else None,
        recipient_email=recipient_email.lower() if recipient_email else None,
        subject=subject,
        snippet=snippet,
        body_text=body_text,
        received_at=received_at,
    )


class GmailOAuthProvider:
    """Gmail API v1 provider with OAuth 2.0 PKCE & History API incremental sync."""

    provider_id = "gmail"

    def __init__(
        self,
        settings_getter: Callable[[], Any],
        *,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._get_settings = settings_getter
        self._transport = transport

    def _config(self) -> tuple[str | None, str | None, str]:
        cfg = self._get_settings()
        client_id = getattr(cfg, "gmail_client_id", None)
        secret_obj = getattr(cfg, "gmail_client_secret", None)
        client_secret = (
            secret_obj.get_secret_value()
            if secret_obj is not None and hasattr(secret_obj, "get_secret_value")
            else (str(secret_obj) if secret_obj else None)
        )
        redirect_uri = str(
            getattr(cfg, "gmail_redirect_uri", None)
            or "http://localhost:8080/api/v1/email/gmail/callback"
        )
        return client_id, client_secret, redirect_uri

    def is_configured(self) -> bool:
        client_id, _, _ = self._config()
        return bool(client_id)

    def configured_redirect_uri(self) -> str:
        _, _, redirect_uri = self._config()
        return redirect_uri

    def build_auth_url(
        self,
        *,
        state: str,
        code_challenge: str,
        redirect_uri: str | None = None,
    ) -> str:
        client_id, _, default_redirect = self._config()
        if not client_id:
            raise GmailConfigError(
                "Gmail OAuth is not configured. Set BT__MODULES__EMAIL__GMAIL_CLIENT_ID "
                "in server/.env."
            )
        params = {
            "client_id": client_id,
            "redirect_uri": redirect_uri or default_redirect,
            "response_type": "code",
            "scope": GMAIL_READONLY_SCOPE,
            "access_type": "offline",
            "prompt": "consent",
            "include_granted_scopes": "true",
            "state": state,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
        }
        return f"{GMAIL_AUTH_ENDPOINT}?{urlencode(params)}"

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(timeout=20.0, transport=self._transport)

    async def exchange_code(
        self,
        *,
        code: str,
        code_verifier: str,
        redirect_uri: str | None = None,
    ) -> OAuthTokenBundle:
        client_id, client_secret, default_redirect = self._config()
        if not client_id:
            raise GmailConfigError("Gmail OAuth client_id is not configured.")
        data: dict[str, str] = {
            "grant_type": "authorization_code",
            "code": code,
            "client_id": client_id,
            "redirect_uri": redirect_uri or default_redirect,
            "code_verifier": code_verifier,
        }
        if client_secret:
            data["client_secret"] = client_secret

        async with self._client() as client:
            tok_resp = await client.post(GMAIL_TOKEN_ENDPOINT, data=data)
            if tok_resp.status_code >= 400:
                detail = _oauth_error_detail(tok_resp)
                raise GmailApiError(
                    tok_resp.status_code,
                    f"Gmail token exchange failed ({tok_resp.status_code}){detail}",
                )
            tok_data = tok_resp.json()
            access_token = str(tok_data["access_token"])
            refresh_token = tok_data.get("refresh_token")
            expires_in = int(tok_data.get("expires_in", 3600))
            scopes = str(tok_data.get("scope") or GMAIL_READONLY_SCOPE)

            prof_resp = await client.get(
                f"{GMAIL_API_BASE}/profile",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if prof_resp.status_code >= 400:
                raise GmailApiError(
                    prof_resp.status_code,
                    f"Gmail profile lookup failed ({prof_resp.status_code})",
                )
            email_address = str(prof_resp.json().get("emailAddress") or "").lower()

        return OAuthTokenBundle(
            access_token=access_token,
            refresh_token=str(refresh_token) if refresh_token else None,
            expires_at=utcnow() + timedelta(seconds=expires_in),
            scopes=scopes,
            email_address=email_address,
        )

    async def refresh_access_token(self, *, refresh_token: str) -> OAuthTokenBundle:
        client_id, client_secret, _ = self._config()
        if not client_id:
            raise GmailConfigError("Gmail OAuth client_id is not configured.")
        data: dict[str, str] = {
            "grant_type": "refresh_token",
            "refresh_token": refresh_token,
            "client_id": client_id,
        }
        if client_secret:
            data["client_secret"] = client_secret

        async with self._client() as client:
            resp = await client.post(GMAIL_TOKEN_ENDPOINT, data=data)
            if resp.status_code >= 400:
                detail = _oauth_error_detail(resp)
                raise GmailApiError(
                    resp.status_code,
                    f"Gmail token refresh failed ({resp.status_code}){detail}",
                )
            tok_data = resp.json()
            expires_in = int(tok_data.get("expires_in", 3600))
            return OAuthTokenBundle(
                access_token=str(tok_data["access_token"]),
                refresh_token=str(tok_data.get("refresh_token") or refresh_token),
                expires_at=utcnow() + timedelta(seconds=expires_in),
                scopes=str(tok_data.get("scope") or GMAIL_READONLY_SCOPE),
                email_address="",
            )

    @retry(
        retry=retry_if_exception(_is_retryable_error),
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=6.0),
        reraise=True,
    )
    async def _get_json(
        self,
        client: httpx.AsyncClient,
        url: str,
        access_token: str,
        params: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        resp = await client.get(
            url,
            headers={"Authorization": f"Bearer {access_token}"},
            params=params,
        )
        if resp.status_code >= 400:
            detail = _oauth_error_detail(resp)
            raise GmailApiError(resp.status_code, f"Gmail API error {resp.status_code}{detail}")
        data: dict[str, Any] = resp.json()
        return data

    async def sync(
        self,
        *,
        address: str,
        access_token: str,
        since_uid: str | None,
        since_history_id: str | None = None,
        lookback_days: int = 14,
        limit: int = 25,
    ) -> SyncBatch:
        del address, since_uid
        message_ids: list[str] = []
        next_history_id: str | None = since_history_id

        async with self._client() as client:
            # 1. Try Gmail History API incremental sync when we already have a historyId
            used_history = False
            if since_history_id:
                try:
                    hist = await self._get_json(
                        client,
                        f"{GMAIL_API_BASE}/history",
                        access_token,
                        params={
                            "startHistoryId": since_history_id,
                            "historyTypes": "messageAdded",
                            "maxResults": str(min(limit, 100)),
                        },
                    )
                    next_history_id = str(hist.get("historyId") or since_history_id)
                    seen: set[str] = set()
                    for item in hist.get("history") or []:
                        for added in item.get("messagesAdded") or []:
                            mid = str((added.get("message") or {}).get("id") or "")
                            if mid and mid not in seen:
                                seen.add(mid)
                                message_ids.append(mid)
                    used_history = True
                except GmailApiError as exc:
                    # 404 means historyId expired; fall back to targeted search
                    if exc.status_code != 404:
                        raise

            # 2. Initial sync or expired historyId -> targeted job query within lookback window
            if not used_history:
                profile = await self._get_json(client, f"{GMAIL_API_BASE}/profile", access_token)
                next_history_id = str(profile.get("historyId") or "") or next_history_id
                query = f"newer_than:{max(1, min(lookback_days, 90))}d {DEFAULT_JOB_SEARCH_QUERY}"
                listed = await self._get_json(
                    client,
                    f"{GMAIL_API_BASE}/messages",
                    access_token,
                    params={"q": query, "maxResults": str(min(limit, 50))},
                )
                for row in listed.get("messages") or []:
                    mid = str(row.get("id") or "")
                    if mid:
                        message_ids.append(mid)

            # 3. Fetch full message payloads
            messages: list[SyncMessage] = []
            for mid in message_ids[:limit]:
                raw = await self._get_json(
                    client,
                    f"{GMAIL_API_BASE}/messages/{mid}",
                    access_token,
                    params={"format": "full"},
                )
                messages.append(_parse_gmail_message(raw))

        next_uid = messages[0].uid if messages else None
        return SyncBatch(
            messages=tuple(messages),
            next_uid=next_uid,
            next_history_id=next_history_id,
            status_label="completed",
        )
