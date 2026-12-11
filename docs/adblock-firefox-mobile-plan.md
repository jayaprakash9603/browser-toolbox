# Ad Blocker on Firefox for Android: diagnosis and plan

Status: investigation and plan only. No code was changed for this document.

## 1. What the code does today (verified in the repo)

- The ad blocker ships **off**. `DEFAULT_ADBLOCK_STATE.enabled = false` in `src/core/adblock/constants.ts`. Nothing turns it on by itself.
- Turning it on goes through `setAdblockState` in `src/core/adblock/adblockService.ts`. It calls `requestAllSitesAccess()` (an optional `<all_urls>` grant) and returns early, leaving the blocker off, if that grant is refused.
- The toggle lives in the One Panel UI (`index.html`, the Ad Blocker tool). On Firefox that UI is `sidebar_action` (`manifest.config.ts`, the `isFirefox` branch). On Chromium it is `side_panel`.
- The toolbar button has no `default_popup`. Clicking it calls `openExtensionPanel` (`src/platform/panel.ts`), which opens the sidebar via `sidebarAction.open()`.
- Static rulesets (`ads`, `privacy`, `youtube`) are declared with `enabled: false` in the manifest and switched on at runtime with `declarativeNetRequest.updateEnabledRulesets` (`src/chrome/background/adblock/rulesets.ts`).
- Cosmetic and scriptlet content scripts are registered with `scripting.registerContentScripts`, some with `world: 'MAIN'`. On mobile Firefox, MAIN-world scripts are limited to the top frame (`prefersTopFrameMainScripts`, `src/platform/adblock/runtime.ts`).
- The Firefox build is MV3 with `strict_min_version: 113.0`.

## 2. Likely causes of "it is not blocking" on Firefox for Android

Ranked by how likely they are, from the code. None is confirmed on a device yet.

1. **The user never reaches the switch.** Firefox for Android has no sidebar. The only entry point is the toolbar button. Because there is no popup, the One Panel UI may not open at all, so the master toggle is unreachable and the blocker stays off. This is the most likely cause.
2. **The permission grant fails on mobile.** `permissions.request` only works inside a handler for a user action, and the request must list the permission in `optional_permissions`. The current flow is `setAdblockState` → `requestAllSitesAccess()`. If the request is made from an async path, or the prompt is refused or never shown, `setAdblockState` returns early and the blocker stays off without any visible message.
3. **Static DNR rulesets may not be enforced on Android.** The MDN compatibility tables could not be read during this investigation, so Fenix support for `declarativeNetRequest` rulesets, and for the rule counts, is **unverified**. If Fenix does not enforce them, network blocking will do nothing even when the toggle is on.
4. **MAIN-world content scripts may not run on Android.** Firefox 128 added `world: 'MAIN'` for MV3. Android support is an inference, not confirmed. Cosmetic hiding and popup blocking depend on it.
5. **The UI is not reachable at all.** `sidebar_action` is not a mobile surface, so even a successful grant is hard to reach for a user.

Facts that are not in dispute:
- Ads on mobile are served the same way as on desktop, so the network rules are still the right first line.
- Firefox for Android supports extensions and runs them in a separate process.

## 3. How ads reach a phone (what has to be blocked)

| Ad type | Where it appears | Blockable in a browser extension? |
|---|---|---|
| Third-party display and iframe ads | Article pages, news sites | Yes: network rules plus cosmetic hiding |
| Sticky bottom and floating banners | Mobile web, `position: fixed` | Yes: cosmetic rules |
| Full-screen interstitials and overlays | Mobile web, after scroll or on exit | Mostly: cosmetic rules and the overlay scriptlets |
| Pop-ups and pop-unders (`window.open`) | Click-jacking and redirect chains | Mostly: MAIN-world popup policy, top frame only on mobile |
| Redirect chains through tracker domains | Ads that bounce through click trackers | Mostly: DNR redirect rules |
| YouTube preroll, mid-roll, Shorts ads (m.youtube.com) | YouTube mobile web | Partly: YouTube ruleset and player scriptlets, not server-side ads |
| AMP ad iframes (cdn.ampproject.org) | Google AMP pages | Partly: network rules where listed |
| Google Search sponsored results | Search results | Partly: cosmetic rules |
| Native app ads (inside Instagram, games, news apps) | Installed apps, not the browser | No |
| In-app webviews that ignore extensions | Some apps open links in their own webview | No |
| First-party ads served from the same domain | Site's own servers | No (not separable from content) |

## 4. Plan to implement

### Phase 0: confirm the cause on a real device (do this first)
- Install the Firefox build on Fenix (release or Beta) and connect it to desktop Firefox with remote debugging over USB.
- Check whether the toggle can be reached at all. Note whether the sidebar or any UI opens.
- In the Fenix extension background console, log `getAdblockState()`, `declarativeNetRequest.getEnabledRulesets()`, and the result of `permissions.contains({origins: ['<all_urls>']})`.
- Load a known ad-heavy page with the blocker on and log network requests and content-script injection.
- Result decides which of causes 1–5 applies. Do not build the fix before this.

### Phase 1: make the blocker reachable on mobile
- Add `action.default_popup` for Firefox so the toolbar button opens a popup with the master toggle, the site card and the allowlist. This is the main mobile entry point.
- Keep `sidebar_action` for desktop Firefox. Use the popup on Android.
- Add an options page (`options_ui`) as a fallback for the full Ad Blocker tool.
- Verify on Fenix that the popup opens and that `action` clicks reach it.

### Phase 2: make enabling reliable
- Call `permissions.request` directly inside the popup's click handler, before any `await`, so the user gesture is kept.
- If the grant is refused, show a visible message in the popup ("Allow access to all sites so the blocker can work"), and keep the toggle visibly off.
- Do not silently return from `setAdblockState`.
- Add an explicit "blocking active" indicator per site so the user can see it working.

### Phase 3: network blocking that does not depend on DNR on Android
- If Phase 0 shows DNR rulesets are not enforced on Fenix, add a blocking `webRequest` fallback for mobile only, behind the existing optional `webRequest` permission. Firefox keeps blocking `webRequest` for extensions. Confirm this on device before relying on it.
- Keep DNR on desktop and Chromium so their behaviour does not change.
- Check the static ruleset size on mobile against memory and rule limits. Keep the mobile list smaller if needed.

### Phase 4: cosmetic and scriptlet blocking
- If MAIN-world content scripts do not run on Fenix, fall back to `scripting.executeScript` with `world: 'MAIN'` on tab load, which the code already has for open tabs (`injectIntoOpenTabs`).
- If that also fails, use the isolated world only: hide elements with CSS and the MutationObserver, and skip the MAIN-world scriptlets on mobile.
- Keep the top-frame-only policy for MAIN scripts on mobile.

### Phase 5: pop-ups and redirects on mobile
- Verify the popup policy on Fenix (MAIN-world `window.open` override, top frame).
- Verify redirect rules in the ads ruleset that send users to tracker domains.

### Phase 6: YouTube on mobile web
- Confirm the YouTube match patterns include `m.youtube.com` and `youtube.com` (check `YOUTUBE_MATCHES`).
- Test preroll and Shorts on m.youtube.com. Set expectations: server-side ads are not blocked.

### Phase 7: test and document
- Run the Fenix matrix in `docs/adblock-firefox-android-test-report.md` with real results. Add rows for popup entry, permission grant, DNR enforcement, MAIN-world injection, and the `webRequest` fallback.
- Keep the desktop Chrome, Edge and Firefox regression checks from that report.

## 5. What "block completely" can and cannot mean

- On desktop and mobile web, the goal is near-complete blocking of network ads, banners, pop-ups and most YouTube ads. Nothing blocks 100% of ads, because some ads are first-party or server-side.
- Native app ads and in-app webviews cannot be blocked by a browser extension.
- The plan above gets mobile Firefox to the same level as desktop, within those limits.

## 6. Open questions to resolve on a device

1. Does Fenix enforce static DNR rulesets (`rule_resources`) and dynamic rules, and at what rule count?
2. Does Fenix run `world: 'MAIN'` content scripts from `registerContentScripts` and `executeScript`?
3. Does `action.default_popup` open on Fenix, and can `permissions.request` be called from it?
4. Does `webRequest` blocking work on Fenix, as the fallback?

## Sources and limits

- Firefox 113 made DNR available to extensions on desktop: https://blog.mozilla.org/addons/2023/05/17/declarativenetrequest-available-in-firefox/
- Firefox 128 added MAIN-world support and MV3 updates: https://blog.mozilla.org/addons/2024/07/10/manifest-v3-updates-landed-in-firefox-128/
- MDN DNR, registerContentScripts, action, sidebar_action and permissions.request pages were fetched. Their Firefox for Android compatibility tables did not render, so **Android support for each API is not confirmed** by these sources. Phase 0 must settle it.
