# Backend host and identity permissions

The optional self-hosted API is **off by default**. Nothing in the extension contacts your backend until you save a URL under **Settings → Integrations** and grant host access.

## Optional host permission

| Permission | When it is requested |
| --- | --- |
| `https://your-api.example.com/*` (or `http://127.0.0.1:8000/*` in development) | Saving or testing a backend URL in Integrations, or signing in against that origin. |

The same `getHostPermissionPattern()` helper used by the API Request Builder builds the pattern. Only that origin is reachable through `BACKEND_REQUEST` messages in the service worker.

## Optional `identity` permission

| Permission | When it is requested |
| --- | --- |
| `identity` | Only when you choose **Google sign-in** on a backend that advertises the `google` auth capability. Email/password sign-in does not use it. |

Tokens never ship in the extension bundle. The access token stays in service-worker memory; the refresh token is stored in `chrome.storage.local` encrypted with AES-GCM under a key derived from the extension id and a per-install salt.

## What leaves the device

When a backend URL is configured and host access is granted, requests go to **your** server only (capabilities, auth, feature APIs, SSE). No developer-operated cloud service is involved.