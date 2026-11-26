---
document_id: tool_security_password_generator
document_type: tool_documentation
module: security
tool: security.password-generator
tool_name: Password Generator
category: security
subcategory: generators
route: /tools/security/password-generator
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/security/registry.ts
  - src/tools/security/password-generator/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Password Generator (`security.password-generator`)

## Tool Identity
- **Tool ID**: `security.password-generator`
- **Tool Name**: Password Generator
- **Category**: Security (`security`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/security/password-generator`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/security/password-generator/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Passwords" inside workspace `security.toolkit` (views: Overview [`security.toolkit`], Cyber Center [`security.cyber-center`], Encode / Decode [`security.encoder-decoder`], Hashing [`security.hash-toolkit`], JWT [`security.jwt-toolkit`], Passwords [`security.password-generator`], Random [`security.random-generator`])
- **Search Keywords & Aliases**: password generator, secure password, random password, strong password, password, generate, random, secure, symbols

## What It Does & Functionality
Generate cryptographically random passwords with charset options.

- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Password Generator** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Passwords** tab inside the **Security Toolkit** workspace (`#/tools/security/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Password Generator`, `password generator`, `secure password`, `password`, `generate`); or the direct tool route `#/tools/security/password-generator`; or **All Tools** (`#/tools`) and filter by **Security** (prefer this over raw category hash URLs).

### Deep-Link Command Palette Shortcuts
- **Uppercase** -> `#/tools/security/password-generator?focus=optUpper`
- **Lowercase** -> `#/tools/security/password-generator?focus=optLower`
- **Numbers** -> `#/tools/security/password-generator?focus=optNumbers`
- **Symbols** -> `#/tools/security/password-generator?focus=optSymbols`
- **No ambiguous** -> `#/tools/security/password-generator?focus=optNoAmbiguous`

## Frontend Implementation
- **Files in Tool Directory (1, ~123 LOC)**: `src/tools/security/password-generator/Tool.tsx`
- **UI Patterns Detected**: search/filter
- **Core Dependencies**: `@/core/engines/password`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/security/password-generator`.

## Related Tools & Documents
- **Related Tools**: Security Toolkit (`security.toolkit`, `#/tools/security/toolkit`), Cyber Security Center (`security.cyber-center`, `#/tools/security/cyber-center`), Encoder / Decoder (`security.encoder-decoder`, `#/tools/security/encoder-decoder`), Hash Toolkit (`security.hash-toolkit`, `#/tools/security/hash-toolkit`), JWT Toolkit (`security.jwt-toolkit`, `#/tools/security/jwt-toolkit`), Random Generator (`security.random-generator`, `#/tools/security/random-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
