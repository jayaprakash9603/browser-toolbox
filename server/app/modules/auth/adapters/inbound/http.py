from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import BaseModel, EmailStr, Field

from app.core.container import ServiceKey, inject
from app.core.http.access import (
    AUTHENTICATED,
    PASSWORD_CHANGE,
    PUBLIC,
    CurrentPrincipal,
    OptionalPrincipal,
)
from app.core.http.client import client_ip, enforce_rate, fingerprint
from app.core.http.problems import (
    FieldError,
    ProblemError,
    bad_request,
    forbidden,
    not_found,
    too_many_requests,
    unauthorized,
)
from app.modules.auth.application.service import (
    AccountSuspended,
    AuthService,
    IdentityRejected,
    InvalidCredentials,
    IssuedSession,
    PasswordRejected,
    RefreshRejected,
    RegistrationClosed,
    SignInUnavailable,
    Throttled,
    TokenRejected,
)
from app.modules.users.api import User

AUTH_SERVICE = ServiceKey[AuthService]("auth.service")
Auth = Annotated[AuthService, Depends(inject(AUTH_SERVICE))]

MAX_PASSWORD = 256


class AccountOut(BaseModel):
    id: str
    email: str
    display_name: str | None
    verified: bool
    roles: list[str]
    must_change_password: bool
    avatar_url: str | None = None
    avatar_uploaded: bool = False


class TokenPairOut(BaseModel):
    token_type: str = "Bearer"  # noqa: S105 - the OAuth token type, not a secret
    access_token: str
    expires_in: int
    access_expires_at: datetime
    refresh_token: str
    refresh_expires_at: datetime
    session_id: str
    user: AccountOut


class AcceptedOut(BaseModel):
    status: str = "accepted"
    message: str


class RegisterIn(BaseModel):
    email: EmailStr = Field(max_length=320)
    password: str = Field(min_length=1, max_length=MAX_PASSWORD)
    display_name: str | None = Field(default=None, max_length=120)


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=MAX_PASSWORD)
    remember: bool = True


class RefreshIn(BaseModel):
    refresh_token: str = Field(min_length=20, max_length=200)


class LogoutIn(BaseModel):
    refresh_token: str | None = Field(default=None, max_length=200)


class TokenIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)


class ForgotIn(BaseModel):
    email: str = Field(min_length=3, max_length=320)


class ResetIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(min_length=1, max_length=MAX_PASSWORD)
    sign_out_everywhere: bool = True


class ResetCheckOut(BaseModel):
    valid: bool
    email: str


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=MAX_PASSWORD)
    new_password: str = Field(min_length=1, max_length=MAX_PASSWORD)
    sign_out_others: bool = True


class StepUpIn(BaseModel):
    password: str = Field(min_length=1, max_length=MAX_PASSWORD)


class StepUpOut(BaseModel):
    step_up_token: str
    expires_at: datetime


class GoogleIn(BaseModel):
    code: str = Field(min_length=1, max_length=2048)
    code_verifier: str = Field(min_length=43, max_length=128)
    redirect_uri: str = Field(min_length=1, max_length=512)
    remember: bool = True


class SessionOut(BaseModel):
    id: str
    current: bool
    remember: bool
    created_at: datetime
    last_seen_at: datetime
    expires_at: datetime
    user_agent: str | None


class RevokedOut(BaseModel):
    revoked: int


class LinkedIdentityOut(BaseModel):
    provider: str


class AuthConfigOut(BaseModel):
    methods: list[str]
    registration: bool
    verification_required: bool
    password_min_length: int
    google_client_id: str | None


def _account(user: User, *, require_verification: bool) -> AccountOut:
    return AccountOut(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        verified=user.verified or not require_verification,
        roles=sorted(user.roles),
        must_change_password=user.must_change_password,
        avatar_url=user.picture_url,
        avatar_uploaded=user.avatar_uploaded,
    )


def _pair(issued: IssuedSession, auth: AuthService, request: Request) -> TokenPairOut:
    ttl = request.app.state.settings.security.access_token_ttl_s
    return TokenPairOut(
        access_token=issued.access_token,
        expires_in=int(ttl),
        access_expires_at=issued.access_expires_at,
        refresh_token=issued.refresh_token,
        refresh_expires_at=issued.refresh_expires_at,
        session_id=issued.session_id,
        user=_account(issued.user, require_verification=auth.policy.require_verification),
    )


def _password_problem(error: PasswordRejected) -> ProblemError:
    return ProblemError(
        422,
        "auth.password_rejected",
        "Choose a stronger password",
        error.problems[0] if error.problems else "Choose a stronger password.",
        errors=[FieldError(field="password", message=message) for message in error.problems],
    )


def _token_problem(error: TokenRejected) -> ProblemError:
    messages = {
        "invalid": "This link is not valid. Request a new one.",
        "expired": "This link has expired. Request a new one.",
        "used": "This link was already used. Request a new one if you still need it.",
    }
    return ProblemError(
        400, f"auth.token_{error.reason}", "Link not usable", messages[error.reason]
    )


GENERIC_LOGIN = "The email or password is incorrect."


def build_router(google_client_id: str | None) -> APIRouter:
    router = APIRouter(tags=["auth"])

    def limits(request: Request) -> tuple[int, int]:
        section = request.app.state.settings.rate_limit
        return int(section.login_per_ip), int(section.login_window_s)

    @router.get("/config", operation_id="authConfig", openapi_extra=PUBLIC)
    async def auth_config(auth: Auth) -> AuthConfigOut:
        policy = auth.policy
        methods = ["password", *(["google"] if auth.google_enabled else [])]
        return AuthConfigOut(
            methods=methods,
            registration=policy.registration_enabled,
            verification_required=policy.require_verification,
            password_min_length=policy.password_min_length,
            google_client_id=google_client_id if auth.google_enabled else None,
        )

    @router.post(
        "/register",
        operation_id="authRegister",
        status_code=status.HTTP_202_ACCEPTED,
        openapi_extra=PUBLIC,
    )
    async def register(payload: RegisterIn, request: Request, auth: Auth) -> AcceptedOut:
        section = request.app.state.settings.rate_limit
        await enforce_rate(
            request,
            "register",
            fingerprint(request, client_ip(request), purpose="ip"),
            limit=int(section.register_per_ip_per_hour),
            window_s=3600,
        )
        try:
            await auth.register(payload.email, payload.password, payload.display_name)
        except RegistrationClosed as error:
            raise forbidden("auth.registration_closed", "Registration is closed.") from error
        except PasswordRejected as error:
            raise _password_problem(error) from error
        return AcceptedOut(
            message="If this address can be registered, we sent a message with next steps."
        )

    @router.post("/login", operation_id="authLogin", openapi_extra=PUBLIC)
    async def login(payload: LoginIn, request: Request, auth: Auth) -> TokenPairOut:
        per_ip, window = limits(request)
        section = request.app.state.settings.rate_limit
        await enforce_rate(
            request,
            "login-ip",
            fingerprint(request, client_ip(request), purpose="ip"),
            limit=per_ip,
            window_s=window,
        )
        await enforce_rate(
            request,
            "login-account",
            fingerprint(request, payload.email.strip(), purpose="email"),
            limit=int(section.login_per_account),
            window_s=window,
        )
        try:
            issued = await auth.login(
                payload.email,
                payload.password,
                remember=payload.remember,
                ip_fingerprint=fingerprint(request, client_ip(request), purpose="ip"),
                user_agent=request.headers.get("user-agent"),
            )
        except InvalidCredentials as error:
            raise unauthorized("auth.invalid_credentials", GENERIC_LOGIN) from error
        except Throttled as error:
            raise too_many_requests(error.retry_after_s) from error
        except AccountSuspended as error:
            raise forbidden("auth.account_suspended", "This account is suspended.") from error
        return _pair(issued, auth, request)

    @router.post("/refresh", operation_id="authRefresh", openapi_extra=PUBLIC)
    async def refresh(payload: RefreshIn, request: Request, auth: Auth) -> TokenPairOut:
        try:
            issued = await auth.refresh(payload.refresh_token)
        except RefreshRejected as error:
            if error.reuse:
                raise unauthorized(
                    "auth.refresh_reused", "This session was signed out for your safety."
                ) from error
            raise unauthorized("auth.refresh_invalid", "Sign in again.") from error
        return _pair(issued, auth, request)

    @router.post(
        "/logout",
        operation_id="authLogout",
        status_code=status.HTTP_204_NO_CONTENT,
        openapi_extra=PUBLIC,
    )
    async def logout(payload: LogoutIn, principal: OptionalPrincipal, auth: Auth) -> Response:
        if principal is not None:
            await auth.logout(principal.session_id)
        elif payload.refresh_token:
            await auth.logout(refresh_token=payload.refresh_token)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @router.get("/sessions", operation_id="authListSessions", openapi_extra=AUTHENTICATED)
    async def list_sessions(principal: CurrentPrincipal, auth: Auth) -> list[SessionOut]:
        sessions = await auth.sessions(principal.user_id)
        return [
            SessionOut(
                id=session.id,
                current=session.id == principal.session_id,
                remember=session.remember,
                created_at=session.created_at,
                last_seen_at=session.last_seen_at,
                expires_at=session.expires_at,
                user_agent=session.user_agent,
            )
            for session in sessions
        ]

    @router.delete(
        "/sessions/{session_id}",
        operation_id="authRevokeSession",
        status_code=status.HTTP_204_NO_CONTENT,
        openapi_extra=AUTHENTICATED,
    )
    async def revoke_session(session_id: str, principal: CurrentPrincipal, auth: Auth) -> Response:
        if not await auth.revoke_session(principal.user_id, session_id):
            raise not_found("Session")
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @router.post(
        "/sessions/revoke-others",
        operation_id="authRevokeOtherSessions",
        openapi_extra=AUTHENTICATED,
    )
    async def revoke_others(principal: CurrentPrincipal, auth: Auth) -> RevokedOut:
        count = await auth.revoke_all(
            principal.user_id, keep=principal.session_id, reason="user_revoked_others"
        )
        return RevokedOut(revoked=count)

    @router.post("/email/verify", operation_id="authVerifyEmail", openapi_extra=PUBLIC)
    async def verify_email(payload: TokenIn, request: Request, auth: Auth) -> AcceptedOut:
        section = request.app.state.settings.rate_limit
        await enforce_rate(
            request,
            "verify",
            fingerprint(request, client_ip(request), purpose="ip"),
            limit=int(section.token_checks_per_ip_per_hour),
            window_s=3600,
        )
        try:
            await auth.verify_email(payload.token)
        except TokenRejected as error:
            raise _token_problem(error) from error
        return AcceptedOut(status="verified", message="Your email address is confirmed.")

    @router.post(
        "/email/resend",
        operation_id="authResendVerification",
        status_code=status.HTTP_202_ACCEPTED,
        openapi_extra=AUTHENTICATED,
    )
    async def resend(principal: CurrentPrincipal, auth: Auth) -> AcceptedOut:
        try:
            await auth.resend_verification(principal.user_id)
        except Throttled as error:
            raise too_many_requests(error.retry_after_s) from error
        return AcceptedOut(message="If your address still needs confirming, we sent a new link.")

    @router.post(
        "/password/forgot",
        operation_id="authForgotPassword",
        status_code=status.HTTP_202_ACCEPTED,
        openapi_extra=PUBLIC,
    )
    async def forgot(payload: ForgotIn, request: Request, auth: Auth) -> AcceptedOut:
        section = request.app.state.settings.rate_limit
        await enforce_rate(
            request,
            "reset-ip",
            fingerprint(request, client_ip(request), purpose="ip"),
            limit=int(section.reset_per_ip_per_hour),
            window_s=3600,
        )
        await auth.forgot_password(payload.email)
        return AcceptedOut(
            message="If an account exists for that address, we sent a link to reset the password."
        )

    @router.post("/password/reset/validate", operation_id="authValidateReset", openapi_extra=PUBLIC)
    async def validate_reset(payload: TokenIn, request: Request, auth: Auth) -> ResetCheckOut:
        section = request.app.state.settings.rate_limit
        await enforce_rate(
            request,
            "reset-check",
            fingerprint(request, client_ip(request), purpose="ip"),
            limit=int(section.token_checks_per_ip_per_hour),
            window_s=3600,
        )
        try:
            masked = await auth.validate_reset(payload.token)
        except TokenRejected as error:
            raise _token_problem(error) from error
        return ResetCheckOut(valid=True, email=masked)

    @router.post(
        "/password/reset",
        operation_id="authResetPassword",
        status_code=status.HTTP_204_NO_CONTENT,
        openapi_extra=PUBLIC,
    )
    async def reset(payload: ResetIn, request: Request, auth: Auth) -> Response:
        section = request.app.state.settings.rate_limit
        await enforce_rate(
            request,
            "reset-submit",
            fingerprint(request, client_ip(request), purpose="ip"),
            limit=int(section.token_checks_per_ip_per_hour),
            window_s=3600,
        )
        try:
            await auth.reset_password(
                payload.token, payload.password, sign_out_everywhere=payload.sign_out_everywhere
            )
        except TokenRejected as error:
            raise _token_problem(error) from error
        except PasswordRejected as error:
            raise _password_problem(error) from error
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @router.post(
        "/password/change",
        operation_id="authChangePassword",
        status_code=status.HTTP_204_NO_CONTENT,
        openapi_extra=PASSWORD_CHANGE,
    )
    async def change_password(
        payload: ChangePasswordIn, request: Request, principal: CurrentPrincipal, auth: Auth
    ) -> Response:
        per_ip, window = limits(request)
        await enforce_rate(
            request, "password-change", principal.user_id, limit=per_ip, window_s=window
        )
        try:
            await auth.change_password(
                principal.user_id,
                principal.session_id,
                payload.current_password,
                payload.new_password,
                sign_out_others=payload.sign_out_others,
            )
        except InvalidCredentials as error:
            raise bad_request(
                "auth.wrong_password", "The current password is incorrect."
            ) from error
        except PasswordRejected as error:
            raise _password_problem(error) from error
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @router.post("/step-up", operation_id="authStepUp", openapi_extra=AUTHENTICATED)
    async def step_up(
        payload: StepUpIn, request: Request, principal: CurrentPrincipal, auth: Auth
    ) -> StepUpOut:
        per_ip, window = limits(request)
        await enforce_rate(request, "step-up", principal.user_id, limit=per_ip, window_s=window)
        try:
            token, expires = await auth.step_up(
                principal.user_id, principal.session_id, payload.password
            )
        except InvalidCredentials as error:
            raise bad_request("auth.wrong_password", "The password is incorrect.") from error
        return StepUpOut(step_up_token=token, expires_at=expires)

    @router.get("/identities", operation_id="authListIdentities", openapi_extra=AUTHENTICATED)
    async def list_identities(
        principal: CurrentPrincipal, auth: Auth
    ) -> list[LinkedIdentityOut]:
        providers = await auth.linked_providers(principal.user_id)
        return [LinkedIdentityOut(provider=provider) for provider in providers]

    @router.post("/oauth/google", operation_id="authGoogle", openapi_extra=PUBLIC)
    async def google(payload: GoogleIn, request: Request, auth: Auth) -> TokenPairOut:
        if not auth.google_enabled:
            raise not_found("Google sign-in")
        per_ip, window = limits(request)
        await enforce_rate(
            request,
            "oauth-ip",
            fingerprint(request, client_ip(request), purpose="ip"),
            limit=per_ip,
            window_s=window,
        )
        try:
            issued = await auth.oauth_login(
                code=payload.code,
                code_verifier=payload.code_verifier,
                redirect_uri=payload.redirect_uri,
                remember=payload.remember,
                ip_fingerprint=fingerprint(request, client_ip(request), purpose="ip"),
                user_agent=request.headers.get("user-agent"),
            )
        except SignInUnavailable as error:
            raise not_found("Google sign-in") from error
        except IdentityRejected as error:
            raise unauthorized("auth.identity_rejected", str(error)) from error
        except RegistrationClosed as error:
            raise forbidden("auth.registration_closed", "Registration is closed.") from error
        except AccountSuspended as error:
            raise forbidden("auth.account_suspended", "This account is suspended.") from error
        except InvalidCredentials as error:
            raise unauthorized("auth.invalid_credentials", GENERIC_LOGIN) from error
        return _pair(issued, auth, request)

    return router
