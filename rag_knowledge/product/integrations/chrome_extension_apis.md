---
document_id: integration_chrome_extension_apis
document_type: integration
module: extension
tool: browser_toolbox
category: platform
subcategory: browser_apis
route: /
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - manifest.config.ts
  - src/chrome/background/index.ts
  - src/core/messaging/types.ts
  - docs/backend/PERMISSIONS.md
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Chrome & Firefox Extension APIs and Permissions

## Required Permissions

- **Chromium (17)**: `sidePanel`, `storage`, `clipboardWrite`, `contextMenus`, `activeTab`, `scripting`, `tabs`, `downloads`, `offscreen`, `tabCapture`, `desktopCapture`, `declarativeNetRequest`, `declarativeNetRequestFeedback`, `alarms`, `notifications`, `webNavigation`, `favicon`
- **Firefox (11)**: `storage`, `clipboardWrite`, `contextMenus`, `activeTab`, `scripting`, `tabs`, `downloads`, `declarativeNetRequest`, `alarms`, `notifications`, `webNavigation`

## Optional Permissions (Requested On-Demand)

- **Chromium Optional (9)**: `clipboardRead`, `webRequest`, `userScripts`, `debugger`, `cookies`, `bookmarks`, `downloads.open`, `history`, `sessions`
- **Firefox Optional (8)**: `clipboardRead`, `webRequest`, `debugger`, `cookies`, `bookmarks`, `downloads.open`, `history`, `sessions`
- **Optional Host Permissions**: `<all_urls>` (granted per-origin via `SiteAccessBar` or broadly when enabling Ad Blocker / Web Protection).

## Declarative Net Request Rulesets

- **`ruleset-ads`** (enabled by default: `false`): `adblock/rulesets/ads.json`
- **`ruleset-privacy`** (enabled by default: `false`): `adblock/rulesets/privacy.json`
- **`ruleset-annoyances`** (enabled by default: `false`): `adblock/rulesets/annoyances.json`
- **`ruleset-youtube`** (enabled by default: `false`): `adblock/rulesets/youtube.json`

## Static Content Scripts

- `src/chrome/content/index.ts` on `https://browser-toolbox.invalid/*` (`run_at: document_idle`)
- `src/simulator-host/content/in-page-trigger.ts` on `http://*/*, https://*/*` (`run_at: document_idle`)
- `src/chrome/content/drawLibraries.ts` on `https://libraries.excalidraw.com/*` (`run_at: document_idle`)

Additional feature content scripts (Ad Blocker, Web Protection, YouTube/WhatsApp/Instagram enhancers, HTTP Interceptor, Job Detector, Picture-in-Picture, React DevTools) are dynamically registered via `chrome.scripting.registerContentScripts` and `scriptRegistry.ts`.

## Background Subsystems (52 registered hooks)

`contextMenuSettings`, `panelAction`, `apiClientSend`, `capture`, `screenshot`, `recorder`, `htmlBundleJob`, `imageDownloadJob`, `downloadManager`, `historyManager`, `adblock`, `protection`, `sitesYoutube`, `sitesWhatsapp`, `sitesInstagram`, `atsKeywords`, `siteQuickActions`, `chatPulseMenuSync`, `imageConvert`, `pip`, `shortcuts`, `toolbarIcon`, `backend`, `netMonitor`, `interceptor`, `redirectTracer`, `linkChecker`, `scraper`, `clipboardCapture`, `timer`, `tasks`, `bookmarks`, `elementInspector`, `fontInspector`, `inspectorFrameFocus`, `colorPicker`, `pageDraw`, `drawLibrary`, `clipboardPanel`, `formMemory`, `jobDetector`, `reactDevtools`, `scriptStudio`, `panelNavigation`, `responsiveViewerFraming`, `simulatorOverlay`, `msimRuntime`, `simulatorOverlayPersist`, `simulatorPopupGuard`, `responsiveViewerEmulation`, `scanCamera`, `securityCenter`
