---
document_id: tool_privacy_ad_blocker
document_type: tool_documentation
module: privacy
tool: privacy.ad-blocker
tool_name: Ad Blocker
category: privacy
subcategory: privacy
route: /tools/privacy/ad-blocker
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/privacy/registry.ts
  - src/tools/privacy/ad-blocker/Tool.tsx
  - src/tools/privacy/ad-blocker/AllowlistEditor.tsx
  - src/tools/privacy/ad-blocker/FilterListToggles.tsx
  - src/chrome/background/adblock/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Ad Blocker (`privacy.ad-blocker`)

## Tool Identity
- **Tool ID**: `privacy.ad-blocker`
- **Tool Name**: Ad Blocker
- **Category**: Privacy (`privacy`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/privacy/ad-blocker`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/privacy/ad-blocker/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: ublock, ad blocker, block ads, adblock, ads, privacy, youtube, tracker, block

## What It Does & Functionality
Local declarativeNetRequest ad, tracker, annoyance, and YouTube ad blocker with cosmetic filtering and per-site controls.

**Problem Solved**: Blocks intrusive ads and trackers locally in Chromium and Firefox using static DNR rulesets (`ruleset-ads`, `ruleset-privacy`, `ruleset-annoyances`, `ruleset-youtube`) and cosmetic scripts without external telemetry.

- **Supported Formats & Outputs**: JSON
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **Ad Blocker** from the **Web & Security** Home section, Command Palette (`Ctrl+K` -> `Ad Blocker`), or route `#/tools/privacy/ad-blocker`.
2. Enable protection and grant optional `<all_urls>` host permission when prompted so declarative rules and cosmetic scripts can operate across sites.
3. Toggle individual filter lists (Ads, Privacy, Annoyances, YouTube), view blocked counts, or pause blocking for the current site.

### Deep-Link Command Palette Shortcuts
- **Filter lists** -> `#/tools/privacy/ad-blocker?focus=filterLists`
- **Allowlist** -> `#/tools/privacy/ad-blocker?focus=allowlist`
- **YouTube ads** -> `#/tools/privacy/ad-blocker?focus=plus-youtube`
- **Block popups** -> `#/tools/privacy/ad-blocker?focus=plus-popups`
- **Cookie banners** -> `#/tools/privacy/ad-blocker?focus=plus-cookies`
- **Distractions** -> `#/tools/privacy/ad-blocker?focus=plus-distractions`
- **Tracking** -> `#/tools/privacy/ad-blocker?focus=plus-tracking`
- **Notifications** -> `#/tools/privacy/ad-blocker?focus=plus-notifications`
- **Ads filter list** -> `#/tools/privacy/ad-blocker?focus=list-ads`
- **Privacy filter list** -> `#/tools/privacy/ad-blocker?focus=list-privacy`
- **Annoyances filter list** -> `#/tools/privacy/ad-blocker?focus=list-annoyances`
- **YouTube filter list** -> `#/tools/privacy/ad-blocker?focus=list-youtube`

## Frontend Implementation
- **Files in Tool Directory (3, ~339 LOC)**: `src/tools/privacy/ad-blocker/AllowlistEditor.tsx`, `src/tools/privacy/ad-blocker/FilterListToggles.tsx`, `src/tools/privacy/ad-blocker/Tool.tsx`
- **UI Patterns Detected**: search/filter, empty state, error state
- **Core Dependencies**: `@/core/adblock`, `@/core/messaging`
- **Feature Dependencies**: `@/features/adblock/components/LiveSites`, `@/features/adblock/components/PlusFeatures`, `@/features/adblock/components/ProtectionHeader`, `@/features/adblock/components/SiteCard`, `@/features/adblock/useAdblock`, `@/features/adblock/useAdblockLive`, `@/features/site-access/PermissionNotice`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `ADBLOCK_REFRESH_LISTS`, `ADBLOCK_RESET_TOTALS`
- **Background / Content Handlers**: `src/chrome/background/adblock/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.

### Known Limitations & Implementation Status
- Firefox does not support `declarativeNetRequestFeedback`, so per-rule live matched-rule feedback is Chromium-only.
- Requires optional `<all_urls>` host permission for cosmetic filtering across arbitrary sites.

## Troubleshooting
- **Ads still appear after enabling**: Confirm `<all_urls>` host permission is granted and reload the active tab so DNR rulesets and cosmetic scripts apply.

## Related Tools & Documents
- **Related Tools**: Web Protection (`privacy.web-protection`, `#/tools/privacy/web-protection`)
- **Related Knowledge Docs**: `product/tools/privacy_web_protection.md`, `product/integrations/chrome_extension_apis.md`
