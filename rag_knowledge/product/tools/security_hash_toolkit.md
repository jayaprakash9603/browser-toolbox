---
document_id: tool_security_hash_toolkit
document_type: tool_documentation
module: security
tool: security.hash-toolkit
tool_name: Hash Toolkit
category: security
subcategory: security
route: /tools/security/hash-toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/security/registry.ts
  - src/tools/security/hash-toolkit/Tool.tsx
  - src/tools/security/hash-toolkit/ChecksumPanel.tsx
  - src/tools/security/hash-toolkit/DigestList.tsx
  - src/tools/security/hash-toolkit/DigestPresetBar.tsx
  - src/tools/security/hash-toolkit/EvidencePanel.tsx
  - src/tools/security/hash-toolkit/FileResultCard.tsx
  - src/tools/security/hash-toolkit/ForensicsViz.tsx
  - src/tools/security/hash-toolkit/HashHero.tsx
  - src/tools/security/hash-toolkit/HmacPanel.tsx
  - src/tools/security/hash-toolkit/IntegrityPanel.tsx
  - src/tools/security/hash-toolkit/QueueToolbar.tsx
  - src/tools/security/hash-toolkit/SessionDashboard.tsx
  - src/tools/security/hash-toolkit/baselineStore.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Hash Toolkit (`security.hash-toolkit`)

## Tool Identity
- **Tool ID**: `security.hash-toolkit`
- **Tool Name**: Hash Toolkit
- **Category**: Security (`security`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/security/hash-toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/security/hash-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Hashing" inside workspace `security.toolkit` (views: Overview [`security.toolkit`], Cyber Center [`security.cyber-center`], Encode / Decode [`security.encoder-decoder`], Hashing [`security.hash-toolkit`], JWT [`security.jwt-toolkit`], Passwords [`security.password-generator`], Random [`security.random-generator`])
- **Search Keywords & Aliases**: sha256, sha-256, md5 hash, hmac, hash generator, checksum, hash, sha, sha256, md5, hmac, digest, checksum

## What It Does & Functionality
Hash files for digital forensics: verify digests, compare bytes, baseline tracking, and sealed evidence reports — all local.

- **Sub-Views / Tabs (4)**: Checksum (`checksum`), Integrity (`integrity`), Evidence (`evidence`), HMAC (`hmac`)
- **Supported Formats & Outputs**: JSON, PDF, Clipboard copy, CSV, SVG
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Hash Toolkit** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Hashing** tab inside the **Security Toolkit** workspace (`#/tools/security/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Hash Toolkit`, `sha256`, `sha-256`, `hash`, `sha`); or the direct tool route `#/tools/security/hash-toolkit`; or **All Tools** (`#/tools`) and filter by **Security** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **Checksum** (`?tab=checksum`), **Integrity** (`?tab=integrity`), **Evidence** (`?tab=evidence`), **HMAC** (`?tab=hmac`).
4. Copy or export your output using the supported formats: JSON, PDF, Clipboard copy, CSV, SVG.

### Deep-Link Command Palette Shortcuts
- **Checksum** -> `#/tools/security/hash-toolkit?tab=checksum`
- **Integrity** -> `#/tools/security/hash-toolkit?tab=integrity`
- **Evidence** -> `#/tools/security/hash-toolkit?tab=evidence`
- **HMAC** -> `#/tools/security/hash-toolkit?tab=hmac`

## Frontend Implementation
- **Files in Tool Directory (18, ~2720 LOC)**: `src/tools/security/hash-toolkit/ChecksumPanel.tsx`, `src/tools/security/hash-toolkit/DigestList.tsx`, `src/tools/security/hash-toolkit/DigestPresetBar.tsx`, `src/tools/security/hash-toolkit/EvidencePanel.tsx`, `src/tools/security/hash-toolkit/FileResultCard.tsx`, `src/tools/security/hash-toolkit/ForensicsViz.tsx`, `src/tools/security/hash-toolkit/HashHero.tsx`, `src/tools/security/hash-toolkit/HmacPanel.tsx`, `src/tools/security/hash-toolkit/IntegrityPanel.tsx`, `src/tools/security/hash-toolkit/QueueToolbar.tsx`, `src/tools/security/hash-toolkit/SessionDashboard.tsx`, `src/tools/security/hash-toolkit/Tool.tsx`, `src/tools/security/hash-toolkit/baselineStore.ts`, `src/tools/security/hash-toolkit/i18n.ts`, `src/tools/security/hash-toolkit/sessionStats.ts` (+3 more)
- **UI Patterns Detected**: search/filter, sorting, table view, empty state, error state
- **Core Dependencies**: `@/core/engines/hash`, `@/core/engines/hash/compare`, `@/core/engines/hash/digests`, `@/core/engines/hash/manifest`, `@/core/engines/hash/report`, `@/core/engines/hash/signature`, `@/core/engines/image`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- **Local Extension Storage Keys**: `tbx.hash.baseline.v1`, `tbx.hash.digestPreset`

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/security/hash-toolkit`.

## Related Tools & Documents
- **Related Tools**: Security Toolkit (`security.toolkit`, `#/tools/security/toolkit`), Cyber Security Center (`security.cyber-center`, `#/tools/security/cyber-center`), Encoder / Decoder (`security.encoder-decoder`, `#/tools/security/encoder-decoder`), JWT Toolkit (`security.jwt-toolkit`, `#/tools/security/jwt-toolkit`), Password Generator (`security.password-generator`, `#/tools/security/password-generator`), Random Generator (`security.random-generator`, `#/tools/security/random-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
