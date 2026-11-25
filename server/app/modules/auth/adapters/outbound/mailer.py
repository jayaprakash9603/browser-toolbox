from __future__ import annotations

import asyncio

import structlog
from jinja2 import Environment, select_autoescape

from app.core.mail import Mail, TransactionalMailer

log = structlog.get_logger("app.auth.mail")

_env = Environment(autoescape=select_autoescape(default=True, default_for_string=True))

_BUTTON = (
    "display:inline-block;padding:10px 16px;background:#111;color:#fff;"
    "border-radius:6px;text-decoration:none"
)
_HTML = _env.from_string(
    """<!doctype html><html>
<body style="font-family:system-ui,sans-serif;color:#111;max-width:560px">
<h2 style="font-size:18px">{{ heading }}</h2>
<p>{{ intro }}</p>
{% if link %}<p><a href="{{ link }}" style="{{ button }}">{{ action }}</a></p>
<p style="color:#555;font-size:13px">Or paste this address into your browser:<br>{{ link }}</p>
{% endif %}
<p style="color:#555;font-size:13px">{{ footer }}</p>
</body></html>"""
)

_TEMPLATES: dict[str, dict[str, str]] = {
    "verification": {
        "subject": "Confirm your email address",
        "heading": "Confirm your email",
        "intro": "Confirm this address to finish setting up your {product} account.",
        "action": "Confirm email",
        "footer": "If you did not create an account, you can ignore this message.",
    },
    "password_reset": {
        "subject": "Reset your password",
        "heading": "Reset your password",
        "intro": "Someone asked to reset the password for your {product} account. The link works "
        "once and expires soon.",
        "action": "Choose a new password",
        "footer": "If this was not you, ignore this message; your password has not changed.",
    },
    "password_changed": {
        "subject": "Your password was changed",
        "heading": "Your password was changed",
        "intro": "The password for your {product} account was just changed and other sessions "
        "were signed out.",
        "action": "",
        "footer": "If this was not you, reset your password right away and contact the "
        "administrator.",
    },
    "account_exists": {
        "subject": "You already have an account",
        "heading": "You already have an account",
        "intro": "Someone tried to create a {product} account with this address, but it already "
        "has one. Sign in, or use 'Forgot password' if you cannot remember it.",
        "action": "",
        "footer": "If this was not you, you can ignore this message.",
    },
    "invitation": {
        "subject": "You have been invited",
        "heading": "You have been invited",
        "intro": "An administrator created a {product} account for you. Choose a password to "
        "start using it.",
        "action": "Set your password",
        "footer": "The link expires in a few days. Ask the administrator for a new one if needed.",
    },
}


class SecurityMail:
    """Renders account emails. Sending happens in the background so that response timing never
    reveals whether an address is registered."""

    def __init__(
        self, mailer: TransactionalMailer, *, product: str, background: bool = True
    ) -> None:
        self._mailer = mailer
        self._product = product
        self._background = background
        self._pending: set[asyncio.Task[None]] = set()

    def _render(self, kind: str, to: str, link: str | None) -> Mail:
        template = {
            key: value.format(product=self._product) for key, value in _TEMPLATES[kind].items()
        }
        text = "\n\n".join(
            part
            for part in (
                template["intro"],
                link and f"{template['action']}: {link}",
                template["footer"],
            )
            if part
        )
        html = _HTML.render(link=link, button=_BUTTON, **template)
        return Mail(
            to=to, subject=template["subject"], text=text, html=html, category=f"auth_{kind}"
        )

    async def _deliver(self, mail: Mail) -> None:
        try:
            await self._mailer.send(mail)
        except Exception:
            log.exception("security_mail_failed", category=mail.category)

    async def _send(self, kind: str, to: str, link: str | None = None) -> None:
        mail = self._render(kind, to, link)
        if not self._background:
            await self._deliver(mail)
            return
        task = asyncio.create_task(self._deliver(mail))
        self._pending.add(task)
        task.add_done_callback(self._pending.discard)

    async def drain(self) -> None:
        if self._pending:
            await asyncio.gather(*self._pending, return_exceptions=True)

    async def verification(self, to: str, link: str) -> None:
        await self._send("verification", to, link)

    async def password_reset(self, to: str, link: str) -> None:
        await self._send("password_reset", to, link)

    async def password_changed(self, to: str) -> None:
        await self._send("password_changed", to)

    async def account_exists(self, to: str) -> None:
        await self._send("account_exists", to)

    async def invitation(self, to: str, link: str) -> None:
        await self._send("invitation", to, link)
