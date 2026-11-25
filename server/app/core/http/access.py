"""Route access policy. Every module route is deny-by-default: it needs a signed-in user with a
verified email unless its `openapi_extra` names a weaker level. Public routes are reviewed in
`tests/core/test_public_routes.py`, which pins the allowlist."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Annotated, Any

from fastapi import Depends, Request

from app.core.container import Container
from app.core.http.problems import ProblemError, forbidden, unauthorized
from app.core.security.principal import (
    PRINCIPAL_RESOLVER,
    STEP_UP_VERIFIER,
    AuthenticationFailed,
    Principal,
)

ACCESS_KEY = "x-bt-access"
# No sign-in needed; a valid token is still resolved so handlers can personalize.
PUBLIC: dict[str, Any] = {ACCESS_KEY: "public"}
# Signed in; email verification not required (profile, sessions, resend verification).
AUTHENTICATED: dict[str, Any] = {ACCESS_KEY: "authenticated"}
# Allowed while a forced password change is pending (change password, sign out, whoami).
PASSWORD_CHANGE: dict[str, Any] = {ACCESS_KEY: "password_change"}
DEFAULT_ACCESS = "verified"

_FAILURES = {
    "expired": ("auth.token_expired", "Your session expired. Sign in again."),
    "revoked": ("auth.session_revoked", "This session was signed out."),
    "suspended": ("auth.account_suspended", "This account is suspended."),
}


def route_access(request: Request) -> str:
    route = request.scope.get("route")
    extra = getattr(route, "openapi_extra", None) or {}
    return str(extra.get(ACCESS_KEY, DEFAULT_ACCESS))


def bearer_token(request: Request) -> str | None:
    header = request.headers.get("authorization")
    if not header:
        return None
    scheme, _, token = header.partition(" ")
    token = token.strip()
    return token if scheme.lower() == "bearer" and token else None


_UNRESOLVED = object()


async def _resolve(request: Request) -> Principal | None:
    cached = getattr(request.state, "principal", _UNRESOLVED)
    if cached is not _UNRESOLVED:
        return cached if isinstance(cached, Principal) else None
    token = bearer_token(request)
    principal: Principal | None = None
    if token is not None:
        container: Container = request.app.state.container
        if not container.has(PRINCIPAL_RESOLVER):
            raise unauthorized("auth.unavailable", "Accounts are not available on this server.")
        try:
            principal = await container.resolve(PRINCIPAL_RESOLVER).resolve(token)
        except AuthenticationFailed as error:
            code, detail = _FAILURES.get(error.reason, ("auth.token_invalid", "Sign in again."))
            raise unauthorized(code, detail) from error
    request.state.principal = principal
    return principal


async def enforce_route_policy(request: Request) -> None:
    access = route_access(request)
    if access == "public":
        try:
            await _resolve(request)
        except ProblemError:
            request.state.principal = None
        return
    principal = await _resolve(request)
    if principal is None:
        raise unauthorized()
    if principal.must_change_password and access != "password_change":
        raise forbidden("auth.password_change_required", "Set a new password to continue.")
    if access == DEFAULT_ACCESS and not principal.verified:
        raise forbidden(
            "auth.verification_required", "Verify your email address to use this feature."
        )


async def optional_principal(request: Request) -> Principal | None:
    try:
        return await _resolve(request)
    except ProblemError:
        return None


async def current_principal(request: Request) -> Principal:
    principal = await _resolve(request)
    if principal is None:
        raise unauthorized()
    return principal


CurrentPrincipal = Annotated[Principal, Depends(current_principal)]
OptionalPrincipal = Annotated[Principal | None, Depends(optional_principal)]


def require_permission(permission: str) -> Callable[..., Awaitable[Principal]]:
    async def dependency(principal: CurrentPrincipal) -> Principal:
        if not principal.can(permission):
            raise forbidden("auth.permission_denied", "You do not have permission for this.")
        return principal

    return dependency


async def require_step_up(request: Request, principal: CurrentPrincipal) -> Principal:
    """High-impact admin changes need a fresh password confirmation (`X-Step-Up` token)."""
    token = request.headers.get("x-step-up")
    container: Container = request.app.state.container
    if not token or not container.has(STEP_UP_VERIFIER):
        raise forbidden("auth.step_up_required", "Confirm your password to make this change.")
    if not await container.resolve(STEP_UP_VERIFIER).verify(principal, token):
        raise forbidden("auth.step_up_required", "Confirm your password to make this change.")
    return principal


StepUpPrincipal = Annotated[Principal, Depends(require_step_up)]
