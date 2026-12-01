from __future__ import annotations

from datetime import timedelta
from typing import Any

from pydantic import Field, SecretStr

from app.core.plugins import Module, ModuleInfo, ModuleSettings, RegistrationContext
from app.core.plugins.module import CapabilityContext, ModuleCapabilities

RESTART: dict[str, Any] = {"reload": "restart_required"}


class AuthSettings(ModuleSettings):
    enabled: bool = True
    registration_enabled: bool = Field(
        default=True, description="Anyone can create an account (otherwise invitation only)"
    )
    require_email_verification: bool = Field(
        default=True, description="Accounts must confirm their email before using features"
    )
    reset_ttl_minutes: int = Field(default=30, ge=5, le=240, description="Reset link lifetime")
    verify_ttl_hours: int = Field(
        default=48, ge=1, le=336, description="Verification link lifetime"
    )
    invitation_ttl_days: int = Field(default=7, ge=1, le=30, description="Invitation lifetime")
    bootstrap_ttl_hours: int = Field(
        default=24, ge=1, le=168, description="Bootstrap token lifetime", json_schema_extra=RESTART
    )
    google_client_id: str | None = Field(
        default=None, description="Google OAuth client id", json_schema_extra=RESTART
    )
    # Environment only (BT__MODULES__AUTH__GOOGLE_CLIENT_SECRET); never in YAML.
    google_client_secret: SecretStr | None = None
    google_redirect_uris: list[str] = Field(
        default_factory=list,
        description="Allowed redirect URIs (https://<extension-id>.chromiumapp.org/...)",
        json_schema_extra=RESTART,
    )


class AuthModule(Module):
    info = ModuleInfo(
        id="auth",
        name="Accounts",
        version="1.0.0",
        description="Sign-in, sessions, password reset, email verification and Google sign-in.",
        requires=("users", "audit"),
        api_prefix="auth",
        table_prefix="auth_",
        core=True,
    )
    settings_model = AuthSettings

    def register_models(self) -> None:
        import app.modules.auth.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.security.jwt import JwtCodec
        from app.core.security.principal import PRINCIPAL_RESOLVER, STEP_UP_VERIFIER
        from app.core.services import (
            MAILER,
            PASSWORDS,
            PERMISSIONS,
            SETTINGS,
            TOKEN_HASHER,
            UOW,
        )
        from app.modules.auth.adapters.inbound.http import AUTH_SERVICE, build_router
        from app.modules.auth.adapters.inbound.pages import build_pages_router
        from app.modules.auth.adapters.outbound.google import GoogleIdentityProvider
        from app.modules.auth.adapters.outbound.links import PublicLinks
        from app.modules.auth.adapters.outbound.mailer import SecurityMail
        from app.modules.auth.adapters.outbound.repository import (
            SqlIdentityRepository,
            SqlOneTimeTokenRepository,
            SqlRefreshTokenRepository,
            SqlSessionRepository,
        )
        from app.modules.auth.api import AUTH_ADMIN, BOOTSTRAP
        from app.modules.auth.application.bootstrap import BootstrapService
        from app.modules.auth.application.ports import (
            IDENTITY_REPO,
            REFRESH_REPO,
            SESSION_REPO,
            TOKEN_REPO,
        )
        from app.modules.auth.application.principal import (
            JwtStepUpVerifier,
            SessionPrincipalResolver,
        )
        from app.modules.auth.application.service import AuthPolicy, AuthService
        from app.modules.users.api import SESSION_REVOKER

        settings = ctx.container.resolve(SETTINGS)
        security = settings.security
        boot = ctx.settings_as(AuthSettings)
        live = ctx.live_settings(AuthSettings)
        if security.jwt_secret is None:
            raise RuntimeError("security.jwt_secret is required for the auth module")

        ctx.repositories.register(SESSION_REPO, SqlSessionRepository)
        ctx.repositories.register(REFRESH_REPO, SqlRefreshTokenRepository)
        ctx.repositories.register(TOKEN_REPO, SqlOneTimeTokenRepository)
        ctx.repositories.register(IDENTITY_REPO, SqlIdentityRepository)

        uow = ctx.container.resolve(UOW)
        jwt = JwtCodec(
            security.jwt_secret.get_secret_value(),
            issuer=security.jwt_issuer,
            access_ttl_s=security.access_token_ttl_s,
        )
        hasher = ctx.container.resolve(TOKEN_HASHER)
        passwords = ctx.container.resolve(PASSWORDS)
        permissions = ctx.container.resolve(PERMISSIONS)

        def policy() -> AuthPolicy:
            current = live()
            return AuthPolicy(
                registration_enabled=current.registration_enabled,
                require_verification=current.require_email_verification,
                password_min_length=security.password_min_length,
                session_ttl=timedelta(hours=security.session_refresh_ttl_h),
                remember_ttl=timedelta(days=security.refresh_token_ttl_days),
                reset_ttl=timedelta(minutes=current.reset_ttl_minutes),
                verify_ttl=timedelta(hours=current.verify_ttl_hours),
                invitation_ttl=timedelta(days=current.invitation_ttl_days),
                resets_per_hour=settings.rate_limit.reset_per_account_per_hour,
                verifications_per_hour=settings.rate_limit.verify_per_account_per_hour,
                step_up_ttl_s=security.step_up_ttl_s,
            )

        identity = None
        if boot.google_client_id and boot.google_client_secret and boot.google_redirect_uris:
            identity = GoogleIdentityProvider(
                client_id=boot.google_client_id,
                client_secret=boot.google_client_secret.get_secret_value(),
                redirect_uris=boot.google_redirect_uris,
            )

        resolver = SessionPrincipalResolver(
            uow=uow,
            jwt=jwt,
            permissions_for=permissions.permissions_for,
            require_verification=lambda: live().require_email_verification,
        )
        service = AuthService(
            uow=uow,
            passwords=passwords,
            hasher=hasher,
            jwt=jwt,
            mailer=SecurityMail(
                ctx.container.resolve(MAILER),
                product="One Panel",
                background=settings.app.env != "test",
            ),
            links=PublicLinks(settings.app.public_url),
            policy=policy,
            identity=identity,
            on_revoke=resolver.invalidate,
        )
        bootstrap = BootstrapService(
            uow=uow,
            passwords=passwords,
            hasher=hasher,
            password_min_length=security.password_min_length,
            token_ttl=timedelta(hours=boot.bootstrap_ttl_hours),
        )
        ctx.provide_value(AUTH_SERVICE, service)
        ctx.provide_value(AUTH_ADMIN, service)
        ctx.provide_value(SESSION_REVOKER, service)
        ctx.provide_value(BOOTSTRAP, bootstrap)
        ctx.provide_value(PRINCIPAL_RESOLVER, resolver)
        ctx.provide_value(STEP_UP_VERIFIER, JwtStepUpVerifier(jwt))
        ctx.add_router(build_router(boot.google_client_id if identity else None))
        ctx.add_router(build_pages_router("One Panel", security.password_min_length))

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        settings = ctx.settings
        if not isinstance(settings, AuthSettings):
            return ModuleCapabilities(features=dict(ctx.features))
        google = bool(
            settings.google_client_id
            and settings.google_client_secret
            and settings.google_redirect_uris
        )
        return ModuleCapabilities(
            features=dict(ctx.features),
            capabilities=("password", *(("google",) if google else ())),
            public=("login", "register", "password_reset"),
            extra={
                "methods": ["password", *(["google"] if google else [])],
                "registration": settings.registration_enabled,
                "verification_required": settings.require_email_verification,
                "google_client_id": settings.google_client_id if google else None,
            },
        )


MODULE = AuthModule()
