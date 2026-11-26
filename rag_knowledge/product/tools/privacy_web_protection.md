---
document_id: tool_privacy_web_protection
document_type: tool_documentation
module: privacy
tool: privacy.web-protection
tool_name: Web Protection
category: privacy
subcategory: privacy
route: /tools/privacy/web-protection
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/privacy/registry.ts
  - src/tools/privacy/web-protection/Tool.tsx
  - src/chrome/background/protection/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Web Protection (`privacy.web-protection`)

## Tool Identity
- **Tool ID**: `privacy.web-protection`
- **Tool Name**: Web Protection
- **Category**: Privacy (`privacy`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/privacy/web-protection`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/privacy/web-protection/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: web protection, internet protection, anti phishing, phishing, malware, scam, security, safe browsing, 360

## What It Does & Functionality
Block known phishing, malware and scam sites. Warns on suspicious sign-in pages.

- **Supported Formats & Outputs**: JSON
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Web Protection** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Popular tools** row near the top of Home; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Web Protection`, `web protection`, `internet protection`, `phishing`, `malware`); or the direct tool route `#/tools/privacy/web-protection`; or **All Tools** (`#/tools`) and filter by **Privacy** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: JSON.

### Deep-Link Command Palette Shortcuts
- **Categories** -> `#/tools/privacy/web-protection?focus=categories`
- **Guards** -> `#/tools/privacy/web-protection?focus=guards`
- **Protection suite** -> `#/tools/privacy/web-protection?focus=suite`

## Frontend Implementation
- **Files in Tool Directory (1, ~139 LOC)**: `src/tools/privacy/web-protection/Tool.tsx`
- **UI Patterns Detected**: search/filter, error state
- **Core Dependencies**: `@/core/messaging`, `@/core/protection`
- **Feature Dependencies**: `@/features/protection/components/CategoryToggles`, `@/features/protection/components/ProtectionSuite`, `@/features/protection/components/ProtectionToolHeader`, `@/features/protection/components/RecentBlocked`, `@/features/protection/components/RedirectEventLog`, `@/features/protection/components/RedirectProtectionSettings`, `@/features/protection/components/TrustedSitesEditor`, `@/features/protection/components/WorkflowPoliciesEditor`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `PROTECTION_RESET_STATS`
- **Background / Content Handlers**: `src/chrome/background/protection/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/privacy/web-protection`.

## Related Tools & Documents
- **Related Tools**: Ad Blocker (`privacy.ad-blocker`, `#/tools/privacy/ad-blocker`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
