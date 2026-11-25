# Email module setup

The email module stores OAuth tokens encrypted at rest and syncs mail through provider adapters. In development, `settings.development.yaml` enables the module with an IMAP stub.

## Development (stub)

1. Enable `email` in your backend `settings.development.yaml` (already on in the repo default).
2. Start the API (`make run` or `uv run uvicorn app.main:app`).
3. In Job Assistant → **Settings**, add a mailbox address. The UI sends a development-only stub token; the server stores it with AES-GCM using your configured encryption keys.
4. Use **Sync now** to exercise checkpoints via `POST /api/v1/email/accounts/{id}/sync`.

## Production providers

| Provider | Adapter | Notes |
| --- | --- | --- |
| Gmail | API + history API | OAuth client id/secret in `server/.env`; use `chrome.identity.launchWebAuthFlow` in the extension and exchange the code on the backend only. |
| Microsoft 365 | Graph delta | Register an app; store tenant/client/secret in `server/.env`. |
| IMAP | Generic UID sync | Host, port, TLS; app passwords recommended; no default credentials. |

## Security

- Tokens never appear in extension storage; only the service worker calls the backend with bearer access tokens.
- Classification and auto-move pipelines require explicit user consent flags (`email_sync`, review queues).
- Set `BT_SECURITY__ENCRYPTION_KEYS` before connecting real mailboxes.

See also [RUNBOOK.md](./RUNBOOK.md) for rotation and [API.md](./API.md) for route details.