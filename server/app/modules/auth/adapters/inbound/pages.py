"""Hosted reset and verification pages. Links put the token in the URL fragment, which browsers
never send to servers or put in Referer headers; the page script reads it, removes it from the
address bar and calls the JSON API."""

from __future__ import annotations

from functools import cache
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse, Response
from jinja2 import Environment, select_autoescape

from app.core.http.access import PUBLIC

ASSETS = Path(__file__).with_name("assets")
PAGE_CSP = (
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; "
    "form-action 'none'; base-uri 'none'; frame-ancestors 'none'"
)
PAGE_HEADERS = {
    "Content-Security-Policy": PAGE_CSP,
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    "X-Frame-Options": "DENY",
}
_env = Environment(autoescape=select_autoescape(default=True, default_for_string=True))


@cache
def _asset(name: str) -> str:
    return (ASSETS / name).read_text(encoding="utf-8")


def _page(
    request: Request, *, mode: str, title: str, product: str, min_length: int
) -> HTMLResponse:
    template = _env.from_string(_asset("page.html"))
    prefix = request.scope.get("root_path", "") + "/api/v1/auth"
    html = template.render(
        mode=mode,
        title=title,
        product=product,
        min_length=min_length,
        api=prefix,
        assets=f"{prefix}/pages/assets",
    )
    return HTMLResponse(html, headers=PAGE_HEADERS)


def build_pages_router(product: str, min_length: int) -> APIRouter:
    router = APIRouter(include_in_schema=False)

    @router.get("/pages/reset", openapi_extra=PUBLIC)
    async def reset_page(request: Request) -> HTMLResponse:
        return _page(
            request,
            mode="reset",
            title="Reset your password",
            product=product,
            min_length=min_length,
        )

    @router.get("/pages/verify", openapi_extra=PUBLIC)
    async def verify_page(request: Request) -> HTMLResponse:
        return _page(
            request,
            mode="verify",
            title="Confirm your email",
            product=product,
            min_length=min_length,
        )

    @router.get("/pages/assets/auth.js", openapi_extra=PUBLIC)
    async def script() -> Response:
        return Response(
            _asset("auth.js"),
            media_type="text/javascript",
            headers={**PAGE_HEADERS, "Cache-Control": "public, max-age=3600"},
        )

    @router.get("/pages/assets/auth.css", openapi_extra=PUBLIC)
    async def styles() -> Response:
        return Response(
            _asset("auth.css"),
            media_type="text/css",
            headers={**PAGE_HEADERS, "Cache-Control": "public, max-age=3600"},
        )

    return router
