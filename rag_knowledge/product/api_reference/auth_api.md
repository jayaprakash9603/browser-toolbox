---
document_id: api_auth
document_type: api_reference
module: auth
tool: backend
category: backend_api
subcategory: auth
route: /api/v1/auth
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/auth/plugin.py
  - server/app/modules/auth/adapters/inbound/http.py
  - server/app/modules/auth/adapters/inbound/pages.py
  - server/app/modules/auth/application/bootstrap.py
  - server/app/modules/auth/application/ports.py
  - server/app/modules/auth/application/principal.py
  - server/app/modules/auth/application/service.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — Accounts (`auth`)

## Module Overview
- **Module ID**: `auth`
- **Description**: Sign-in, sessions, password reset, email verification and Google sign-in.
- **API Prefix**: `/api/v1/auth`
- **Requires**: `users`, `audit`
- **Optional Dependencies**: None
- **Capabilities**: None
- **Feature Flags**: None
- **Database Tables**: `auth_sessions`, `auth_refresh_tokens`, `auth_tokens`, `auth_identities`

## HTTP Endpoints (20)
- **`GET /api/v1/auth/config`**
  - Operation ID: `authConfig` | Access: `public` | Response: `200 application/json` (`AuthConfigOut`)
- **`POST /api/v1/auth/register`**
  - Operation ID: `authRegister` | Access: `public` | Response: `202 application/json` (`AcceptedOut`)
  - Request Body: `RegisterIn` (fields: `email`, `password`, `display_name`)
- **`POST /api/v1/auth/login`**
  - Operation ID: `authLogin` | Access: `public` | Response: `200 application/json` (`TokenPairOut`)
  - Request Body: `LoginIn` (fields: `email`, `password`, `remember`)
- **`POST /api/v1/auth/refresh`**
  - Operation ID: `authRefresh` | Access: `public` | Response: `200 application/json` (`TokenPairOut`)
  - Request Body: `RefreshIn` (fields: `refresh_token`)
- **`POST /api/v1/auth/logout`**
  - Operation ID: `authLogout` | Access: `public` | Response: `204 application/json`
  - Request Body: `LogoutIn` (fields: `refresh_token`)
- **`GET /api/v1/auth/sessions`**
  - Operation ID: `authListSessions` | Access: `authenticated` | Response: `200 application/json` (`SessionOut`)
- **`DELETE /api/v1/auth/sessions/{session_id}`**
  - Operation ID: `authRevokeSession` | Access: `authenticated` | Response: `204 application/json`
- **`POST /api/v1/auth/sessions/revoke-others`**
  - Operation ID: `authRevokeOtherSessions` | Access: `authenticated` | Response: `200 application/json` (`RevokedOut`)
- **`POST /api/v1/auth/email/verify`**
  - Operation ID: `authVerifyEmail` | Access: `public` | Response: `200 application/json` (`AcceptedOut`)
  - Request Body: `TokenIn` (fields: `token`)
- **`POST /api/v1/auth/email/resend`**
  - Operation ID: `authResendVerification` | Access: `authenticated` | Response: `202 application/json` (`AcceptedOut`)
- **`POST /api/v1/auth/password/forgot`**
  - Operation ID: `authForgotPassword` | Access: `public` | Response: `202 application/json` (`AcceptedOut`)
  - Request Body: `ForgotIn` (fields: `email`)
- **`POST /api/v1/auth/password/reset/validate`**
  - Operation ID: `authValidateReset` | Access: `public` | Response: `200 application/json` (`ResetCheckOut`)
  - Request Body: `TokenIn` (fields: `token`)
- **`POST /api/v1/auth/password/reset`**
  - Operation ID: `authResetPassword` | Access: `public` | Response: `204 application/json`
  - Request Body: `ResetIn` (fields: `token`, `password`, `sign_out_everywhere`)
- **`POST /api/v1/auth/password/change`**
  - Operation ID: `authChangePassword` | Access: `password_change` | Response: `204 application/json`
  - Request Body: `ChangePasswordIn` (fields: `current_password`, `new_password`, `sign_out_others`)
- **`POST /api/v1/auth/step-up`**
  - Operation ID: `authStepUp` | Access: `authenticated` | Response: `200 application/json` (`StepUpOut`)
  - Request Body: `StepUpIn` (fields: `password`)
- **`POST /api/v1/auth/oauth/google`**
  - Operation ID: `authGoogle` | Access: `public` | Response: `200 application/json` (`TokenPairOut`)
  - Request Body: `GoogleIn` (fields: `code`, `code_verifier`, `redirect_uri`, `remember`)
- **`GET /api/v1/auth/pages/reset`**
  - Operation ID: `n/a` | Access: `authenticated` | Response: `200 application/json`
- **`GET /api/v1/auth/pages/verify`**
  - Operation ID: `n/a` | Access: `authenticated` | Response: `200 application/json`
- **`GET /api/v1/auth/pages/assets/auth.js`**
  - Operation ID: `n/a` | Access: `authenticated` | Response: `200 application/json`
- **`GET /api/v1/auth/pages/assets/auth.css`**
  - Operation ID: `n/a` | Access: `authenticated` | Response: `200 application/json`
