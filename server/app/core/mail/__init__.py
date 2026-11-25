"""Transactional email (verification, password reset, security notices, digests).

Separate from the user mailbox integration in the email module: this is the server's own
sender. Console and memory providers exist for development and tests only."""

from __future__ import annotations

import asyncio
import smtplib
from dataclasses import dataclass, field
from email.message import EmailMessage
from email.utils import parseaddr
from typing import Any, Protocol

import httpx
import structlog

from app.core.config import MailSection

log = structlog.get_logger("app.mail")


@dataclass(frozen=True, slots=True)
class Mail:
    to: str
    subject: str
    text: str
    html: str | None = None
    # Provider tag for analytics/suppression lists; never contains personal data.
    category: str = "transactional"
    headers: dict[str, str] = field(default_factory=dict)


class MailDeliveryError(RuntimeError):
    pass


class TransactionalMailer(Protocol):
    async def send(self, mail: Mail) -> None: ...


class ConsoleMailer:
    """Development only: prints the message (including links) to the server log."""

    def __init__(self, sender: str) -> None:
        self.sender = sender

    async def send(self, mail: Mail) -> None:
        log.warning(
            "console_mail",
            to=mail.to,
            subject=mail.subject,
            body=mail.text,
            note="development mail provider; configure mail.provider for real delivery",
        )


class MemoryMailer:
    """Tests only: keeps messages so tests can follow verification and reset links."""

    def __init__(self) -> None:
        self.outbox: list[Mail] = []

    async def send(self, mail: Mail) -> None:
        self.outbox.append(mail)

    def last_to(self, address: str) -> Mail | None:
        for mail in reversed(self.outbox):
            if mail.to == address:
                return mail
        return None


class SmtpMailer:
    def __init__(self, section: MailSection) -> None:
        if not section.smtp_host:
            raise ValueError("mail.smtp_host is required for the smtp provider")
        self.section = section

    def _deliver(self, message: EmailMessage) -> None:
        section = self.section
        host = section.smtp_host or ""
        with smtplib.SMTP(host, section.smtp_port, timeout=section.timeout_s) as client:
            if section.smtp_starttls:
                client.starttls()
            if section.smtp_username and section.smtp_password:
                client.login(section.smtp_username, section.smtp_password.get_secret_value())
            client.send_message(message)

    async def send(self, mail: Mail) -> None:
        message = EmailMessage()
        message["From"] = self.section.from_address
        message["To"] = mail.to
        message["Subject"] = mail.subject
        if self.section.reply_to:
            message["Reply-To"] = self.section.reply_to
        for name, value in mail.headers.items():
            message[name] = value
        message.set_content(mail.text)
        if mail.html:
            message.add_alternative(mail.html, subtype="html")
        try:
            await asyncio.to_thread(self._deliver, message)
        except (smtplib.SMTPException, OSError) as error:
            raise MailDeliveryError(f"smtp delivery failed: {type(error).__name__}") from error


class _HttpApiMailer:
    endpoint: str

    def __init__(self, section: MailSection, client: httpx.AsyncClient | None = None) -> None:
        if section.api_key is None:
            raise ValueError("mail.api_key is required for this provider")
        self.section = section
        self._client = client or httpx.AsyncClient(timeout=section.timeout_s)

    def _headers(self) -> dict[str, str]:
        raise NotImplementedError

    def _payload(self, mail: Mail) -> dict[str, Any]:
        raise NotImplementedError

    async def send(self, mail: Mail) -> None:
        try:
            response = await self._client.post(
                self.endpoint, headers=self._headers(), json=self._payload(mail)
            )
        except httpx.HTTPError as error:
            raise MailDeliveryError(f"{type(self).__name__} request failed") from error
        if response.status_code >= 300:
            raise MailDeliveryError(f"{type(self).__name__} returned {response.status_code}")

    @property
    def _key(self) -> str:
        if self.section.api_key is None:
            raise MailDeliveryError(f"{type(self).__name__} needs mail.api_key")
        return self.section.api_key.get_secret_value()


class PostmarkMailer(_HttpApiMailer):
    endpoint = "https://api.postmarkapp.com/email"

    def _headers(self) -> dict[str, str]:
        return {"X-Postmark-Server-Token": self._key, "Accept": "application/json"}

    def _payload(self, mail: Mail) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "From": self.section.from_address,
            "To": mail.to,
            "Subject": mail.subject,
            "TextBody": mail.text,
            "Tag": mail.category,
            "MessageStream": "outbound",
        }
        if mail.html:
            payload["HtmlBody"] = mail.html
        if self.section.reply_to:
            payload["ReplyTo"] = self.section.reply_to
        return payload


class ResendMailer(_HttpApiMailer):
    endpoint = "https://api.resend.com/emails"

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self._key}"}

    def _payload(self, mail: Mail) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "from": self.section.from_address,
            "to": [mail.to],
            "subject": mail.subject,
            "text": mail.text,
            "tags": [{"name": "category", "value": mail.category}],
        }
        if mail.html:
            payload["html"] = mail.html
        if self.section.reply_to:
            payload["reply_to"] = self.section.reply_to
        return payload


class SendgridMailer(_HttpApiMailer):
    endpoint = "https://api.sendgrid.com/v3/mail/send"

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self._key}"}

    def _payload(self, mail: Mail) -> dict[str, Any]:
        name, address = parseaddr(self.section.from_address)
        content = [{"type": "text/plain", "value": mail.text}]
        if mail.html:
            content.append({"type": "text/html", "value": mail.html})
        payload: dict[str, Any] = {
            "personalizations": [{"to": [{"email": mail.to}]}],
            "from": {"email": address, "name": name} if name else {"email": address},
            "subject": mail.subject,
            "content": content,
            "categories": [mail.category],
        }
        if self.section.reply_to:
            payload["reply_to"] = {"email": parseaddr(self.section.reply_to)[1]}
        return payload


def build_mailer(section: MailSection) -> TransactionalMailer:
    match section.provider:
        case "console":
            return ConsoleMailer(section.from_address)
        case "memory":
            return MemoryMailer()
        case "smtp":
            return SmtpMailer(section)
        case "postmark":
            return PostmarkMailer(section)
        case "resend":
            return ResendMailer(section)
        case "sendgrid":
            return SendgridMailer(section)


__all__ = [
    "ConsoleMailer",
    "Mail",
    "MailDeliveryError",
    "MemoryMailer",
    "PostmarkMailer",
    "ResendMailer",
    "SendgridMailer",
    "SmtpMailer",
    "TransactionalMailer",
    "build_mailer",
]
