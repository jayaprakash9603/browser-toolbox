---
document_id: tool_security_random_generator
document_type: tool_documentation
module: security
tool: security.random-generator
tool_name: Random Generator
category: security
subcategory: generators
route: /tools/security/random-generator
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/security/registry.ts
  - src/tools/security/random-generator/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Random Generator (`security.random-generator`)

## Tool Identity
- **Tool ID**: `security.random-generator`
- **Tool Name**: Random Generator
- **Category**: Security (`security`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/security/random-generator`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/security/random-generator/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Random" inside workspace `security.toolkit` (views: Overview [`security.toolkit`], Cyber Center [`security.cyber-center`], Encode / Decode [`security.encoder-decoder`], Hashing [`security.hash-toolkit`], JWT [`security.jwt-toolkit`], Passwords [`security.password-generator`], Random [`security.random-generator`])
- **Search Keywords & Aliases**: random number, random string, random token, random hex, secure random, random, number, string, hex, bytes, token, uuid

## What It Does & Functionality
Cryptographically random numbers, strings, hex, UUIDs and NanoIDs.

- **Sub-Views / Tabs (5)**: number (`number`), string (`string`), hex (`hex`), UUID (`uuid`), NanoID (`nanoid`)
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Random Generator** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Random** tab inside the **Security Toolkit** workspace (`#/tools/security/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Random Generator`, `random number`, `random string`, `random`, `number`); or the direct tool route `#/tools/security/random-generator`; or **All Tools** (`#/tools`) and filter by **Security** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **number** (`?tab=number`), **string** (`?tab=string`), **hex** (`?tab=hex`), **UUID** (`?tab=uuid`), **NanoID** (`?tab=nanoid`).

### Deep-Link Command Palette Shortcuts
- **Random number** -> `#/tools/security/random-generator?tab=number`
- **Random string** -> `#/tools/security/random-generator?tab=string`
- **Random hex** -> `#/tools/security/random-generator?tab=hex`
- **UUID** -> `#/tools/security/random-generator?tab=uuid`
- **NanoID** -> `#/tools/security/random-generator?tab=nanoid`

## Frontend Implementation
- **Files in Tool Directory (1, ~127 LOC)**: `src/tools/security/random-generator/Tool.tsx`
- **Core Dependencies**: `@/core/engines/id`, `@/core/engines/password`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/security/random-generator`.

## Related Tools & Documents
- **Related Tools**: Security Toolkit (`security.toolkit`, `#/tools/security/toolkit`), Cyber Security Center (`security.cyber-center`, `#/tools/security/cyber-center`), Encoder / Decoder (`security.encoder-decoder`, `#/tools/security/encoder-decoder`), Hash Toolkit (`security.hash-toolkit`, `#/tools/security/hash-toolkit`), JWT Toolkit (`security.jwt-toolkit`, `#/tools/security/jwt-toolkit`), Password Generator (`security.password-generator`, `#/tools/security/password-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
