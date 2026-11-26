---
document_id: tool_security_encoder_decoder
document_type: tool_documentation
module: security
tool: security.encoder-decoder
tool_name: Encoder / Decoder
category: security
subcategory: security
route: /tools/security/encoder-decoder
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/security/registry.ts
  - src/tools/security/encoder-decoder/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Encoder / Decoder (`security.encoder-decoder`)

## Tool Identity
- **Tool ID**: `security.encoder-decoder`
- **Tool Name**: Encoder / Decoder
- **Category**: Security (`security`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/security/encoder-decoder`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/security/encoder-decoder/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Encode / Decode" inside workspace `security.toolkit` (views: Overview [`security.toolkit`], Cyber Center [`security.cyber-center`], Encode / Decode [`security.encoder-decoder`], Hashing [`security.hash-toolkit`], JWT [`security.jwt-toolkit`], Passwords [`security.password-generator`], Random [`security.random-generator`])
- **Search Keywords & Aliases**: base64 encode, base64 decode, url encode, html entities, hex encode, base64, url, html, unicode, hex, encode, decode, escape

## What It Does & Functionality
Base64, URL, HTML, Unicode and Hex encoding and decoding.

- **Supported Formats & Outputs**: HTML
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Encoder / Decoder** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Encode / Decode** tab inside the **Security Toolkit** workspace (`#/tools/security/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Encoder / Decoder`, `base64 encode`, `base64 decode`, `base64`, `url`); or the direct tool route `#/tools/security/encoder-decoder`; or **All Tools** (`#/tools`) and filter by **Security** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: HTML.

## Frontend Implementation
- **Files in Tool Directory (1, ~112 LOC)**: `src/tools/security/encoder-decoder/Tool.tsx`
- **Core Dependencies**: `@/core/engines/encoding`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/security/encoder-decoder`.

## Related Tools & Documents
- **Related Tools**: Security Toolkit (`security.toolkit`, `#/tools/security/toolkit`), Cyber Security Center (`security.cyber-center`, `#/tools/security/cyber-center`), Hash Toolkit (`security.hash-toolkit`, `#/tools/security/hash-toolkit`), JWT Toolkit (`security.jwt-toolkit`, `#/tools/security/jwt-toolkit`), Password Generator (`security.password-generator`, `#/tools/security/password-generator`), Random Generator (`security.random-generator`, `#/tools/security/random-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
