---
document_id: tool_security_cyber_center
document_type: tool_documentation
module: security
tool: security.cyber-center
tool_name: Cyber Security Center
category: security
subcategory: security
route: /tools/security/cyber-center
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/security/registry.ts
  - src/tools/security/cyber-center/Tool.tsx
  - src/tools/security/cyber-center/BreachesTab.tsx
  - src/tools/security/cyber-center/CookiesTab.tsx
  - src/tools/security/cyber-center/DnsTab.tsx
  - src/tools/security/cyber-center/FileScannerTab.tsx
  - src/tools/security/cyber-center/FingerprintTab.tsx
  - src/tools/security/cyber-center/LogsTab.tsx
  - src/tools/security/cyber-center/NetworkTab.tsx
  - src/tools/security/cyber-center/OverviewTab.tsx
  - src/tools/security/cyber-center/PasswordsTab.tsx
  - src/tools/security/cyber-center/PermissionsTab.tsx
  - src/tools/security/cyber-center/PrivacyTab.tsx
  - src/tools/security/cyber-center/ProtectionTab.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Cyber Security Center (`security.cyber-center`)

## Tool Identity
- **Tool ID**: `security.cyber-center`
- **Tool Name**: Cyber Security Center
- **Category**: Security (`security`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/security/cyber-center`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/security/cyber-center/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Cyber Center" inside workspace `security.toolkit` (views: Overview [`security.toolkit`], Cyber Center [`security.cyber-center`], Encode / Decode [`security.encoder-decoder`], Hashing [`security.hash-toolkit`], JWT [`security.jwt-toolkit`], Passwords [`security.password-generator`], Random [`security.random-generator`])
- **Search Keywords & Aliases**: cyber security, security center, privacy center, website audit, security, privacy, tracker, cookie, phishing, malware, https, audit, dns, fingerprint, breach

## What It Does & Functionality
Unified browser security, privacy protection, website inspection, and threat intelligence.

- **Supported Formats & Outputs**: JSON, Markdown, SVG
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Cyber Security Center** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Cyber Center** tab inside the **Security Toolkit** workspace (`#/tools/security/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Cyber Security Center`, `cyber security`, `security center`, `security`, `privacy`); or the direct tool route `#/tools/security/cyber-center`; or **All Tools** (`#/tools`) and filter by **Security** (prefer this over raw category hash URLs).
3. Provide or paste your input into the available controls (e.g., "email@example.com", "Filter name or domain…", "example.com", "Search description, host, type…", "Filter URL, host, method…").
4. Run actions using the toolbar/panel controls such as **Check breaches**, **Allow cookie access**, **Delete selected**, **Delete this domain’s cookies**, **Export metadata**, **Lookup**.
5. Copy or export your output using the supported formats: JSON, Markdown, SVG.

## Frontend Implementation
- **Files in Tool Directory (19, ~2329 LOC)**: `src/tools/security/cyber-center/BreachesTab.tsx`, `src/tools/security/cyber-center/CookiesTab.tsx`, `src/tools/security/cyber-center/DnsTab.tsx`, `src/tools/security/cyber-center/FileScannerTab.tsx`, `src/tools/security/cyber-center/FingerprintTab.tsx`, `src/tools/security/cyber-center/LogsTab.tsx`, `src/tools/security/cyber-center/NetworkTab.tsx`, `src/tools/security/cyber-center/OverviewTab.tsx`, `src/tools/security/cyber-center/PasswordsTab.tsx`, `src/tools/security/cyber-center/PermissionsTab.tsx`, `src/tools/security/cyber-center/PrivacyTab.tsx`, `src/tools/security/cyber-center/ProtectionTab.tsx`, `src/tools/security/cyber-center/SettingsTab.tsx`, `src/tools/security/cyber-center/Tool.tsx`, `src/tools/security/cyber-center/TrackersTab.tsx` (+4 more)
- **Primary Actions / Buttons**: Check breaches, Allow cookie access, Delete selected, Delete this domain’s cookies, Export metadata, Lookup, Lookup this tab, Probe active page, Export, Clear, Third-party, Refresh, Generate, Inspect
- **Inputs / Form Controls**: email@example.com, Filter name or domain…, example.com, Search description, host, type…, Filter URL, host, method…, Filter events…, Paste a password to score locally, Cloudflare, https://cloudflare-dns.com/dns-query, ads.example
- **UI Patterns Detected**: search/filter, table view, loading state, empty state, error state
- **Core Dependencies**: `@/core/adblock`, `@/core/engines/hash/digests`, `@/core/engines/password`, `@/core/protection`, `@/core/security-center`
- **Feature Dependencies**: `@/features/security-center/actions`, `@/features/security-center/hooks`, `@/features/security-center/runScan`, `@/features/site-access/PermissionNotice`, `@/features/site-access/usePermissionGranted`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/security/cyber-center`.

## Related Tools & Documents
- **Related Tools**: Security Toolkit (`security.toolkit`, `#/tools/security/toolkit`), Encoder / Decoder (`security.encoder-decoder`, `#/tools/security/encoder-decoder`), Hash Toolkit (`security.hash-toolkit`, `#/tools/security/hash-toolkit`), JWT Toolkit (`security.jwt-toolkit`, `#/tools/security/jwt-toolkit`), Password Generator (`security.password-generator`, `#/tools/security/password-generator`), Random Generator (`security.random-generator`, `#/tools/security/random-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
