# Email Intelligence & Gmail OAuth 2.0 Setup

The `email` module connects user mailboxes to the local FastAPI backend, syncs job-application updates incrementally using Gmail's **History API**, classifies messages with contextual rules + local Ollama AI, and matches them to tracked applications with conflict protection.

## 1. Gmail OAuth 2.0 Setup (Recommended)

Browser Tool Box requests only the least-privilege **`https://www.googleapis.com/auth/gmail.readonly`** scope. It never sends, modifies, or deletes email, and OAuth tokens are encrypted at rest with AES-GCM via the backend `KeyRing`.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Enable the **Gmail API** under **APIs & Services → Library**.
3. Configure the **OAuth consent screen**:
   - User Type: **External** (add your own Gmail address under **Test users** while in Testing mode).
   - Scopes: add `https://www.googleapis.com/auth/gmail.readonly`.
4. Under **Google Auth Platform → Clients**, create a **Web application** client:
   - **Authorized JavaScript origins** (optional for dev UI): `http://localhost:3000`
   - **Authorized redirect URIs** (must match the FastAPI route and listening port exactly):
     ```
     http://127.0.0.1:8080/api/v1/email/gmail/callback
     http://localhost:8080/api/v1/email/gmail/callback
     ```
     Use **`http://`**, never `https://`. Chrome often upgrades `https://127.0.0.1` and then shows
     `ERR_SSL_PROTOCOL_ERROR` because the local API is HTTP-only. Prefer **`localhost`** (Chrome
     treats it as a secure origin over HTTP). Local dev uses port **8080**. The path is always
     `/api/v1/email/gmail/callback` — not `/api/email/oauth/gmail/callback`.
5. Add the credentials to `server/.env` (gitignored; see `server/.env.example`). Use the `BT__` nested
   keys the server actually loads:
   ```env
   BT__MODULES__EMAIL__GMAIL_CLIENT_ID=your-client-id.apps.googleusercontent.com
   BT__MODULES__EMAIL__GMAIL_CLIENT_SECRET=your-client-secret
   BT__MODULES__EMAIL__GMAIL_REDIRECT_URI=http://127.0.0.1:8080/api/v1/email/gmail/callback
   ```
   Do not commit the JSON Google downloads (`client_secret*.json`); copy only Client ID and Secret into `.env`.
6. Ensure encryption keys are set (`BT_SECURITY__ENCRYPTION_KEYS`) and restart the local backend server.
7. In the Chrome extension, open **Job Assistant → Settings → Email Intelligence** and click **Connect Gmail (OAuth)**.

### Chrome `ERR_SSL_PROTOCOL_ERROR` on the callback

The local API is **HTTP only**. Chrome (HTTPS-First / “Always use secure connections”) often upgrades
`127.0.0.1` to **https**, then fails with `ERR_SSL_PROTOCOL_ERROR`. Other browsers usually keep `http://`.

If you already landed on the error page and the address still has `?code=` / `?state=`:

1. In the address bar, change `https://127.0.0.1:8080` to `http://127.0.0.1:8080` (or `http://localhost:8080`) and press Enter.
2. If the code expired, click **Connect Gmail** again after the Google Console URIs include `http://localhost:8080/...`.

To stop Chrome upgrading loopback:

1. Open `chrome://settings/security` and turn off **Always use secure connections** while testing, or
2. Open `chrome://net-internals/#hsts`, delete domain `127.0.0.1` (and `localhost` if listed).

### App login vs Gmail mailbox

- **Settings → Integrations → Account** is your Browser Tool Box backend user (for example `user@example.com`).
- **Email Intelligence → connected mailbox** is the Google account you authorize for read-only mail sync; it can be a
  different address (for example a personal inbox with job mail).

### Google OAuth Testing mode

While the consent screen is **External** and **Testing**:

- Only Gmail addresses listed as **Test users** in Google Cloud can complete **Connect Gmail**.
- Add every inbox you plan to authorize (not only your app-login email).
- Refresh tokens for restricted scopes such as `gmail.readonly` may expire after **7 days**; reconnect or move toward
  production verification when you are ready to ship.

## 2. Automated Daily Sync & Manual Sync

- Each connected account supports a configurable **Daily Auto-Sync** toggle, **Preferred Sync Hour (UTC)**, and **Lookback Window** (7–60 days).
- APScheduler runs `email.sync.daily_dispatch` every 30 minutes and triggers incremental History API syncs once per day at each account's configured UTC hour.
- If a Gmail `historyId` expires (`404`), the adapter automatically falls back to a targeted job-email search within the configured lookback window and establishes a new checkpoint.
- Users can trigger an on-demand sync anytime via the **Sync Email** button in the Job Assistant header or Settings panel.

## 3. Local Development Stub (IMAP)

For local development or automated tests without Google OAuth credentials:

1. Ensure `email` is enabled in `settings.development.yaml`.
2. In **Job Assistant → Settings**, expand **Add local dev / IMAP stub mailbox** and add any address.
3. Click **Sync** to test checkpoints, classification, and review queues via `ImapStubProvider`.

## 4. Security & Privacy Guarantees

- Access and refresh tokens never enter browser extension storage; they stay encrypted in `em_accounts` on your local backend.
- Email classification strips scripts/styles and wraps untrusted email text inside `<untrusted_email_content>` fencing before invoking local Ollama.
- Manual status overrides on applications are protected: conflicting automated email updates are routed to the **Review Queue** rather than silently overwriting user edits.

See also [RUNBOOK.md](./RUNBOOK.md) for key rotation and [API.md](./API.md) for route details.
