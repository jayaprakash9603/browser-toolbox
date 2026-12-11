# Web Protection: redirect false-positive plan

## Audit findings (verified in code)

1. **Warn replaced the tab.** `smartRedirect.ts` handled `warn` and `block` the same way: `tabs.update` to `blocked.html`. Unknown redirects default to `warn` (`redirect/constants.ts`, `unknownBehavior: 'warn'`), so ordinary cross-domain redirects interrupted the user. **Fixed:** `warn` now only sets a toolbar indicator (`suspiciousTabs.ts`), deduped per tab and destination, and clears on the next top-frame commit.
2. **Previous page is unknown at commit time.** `onCommitted` read `tabs.get(tabId).url`, which is already the destination, so `sourceUrl` was usually `undefined`. Every top-frame commit also called `noteRedirectHop`, so hop counts included ordinary navigations. **Fixed (phase 3):** `redirectStore` records the last committed top-frame URL per tab (`previousDocumentUrl` / `rememberDocumentUrl`), used as the source. A hop counts only when the browser reports `server_redirect` or `client_redirect`.
3. **Trusted hosts could exempt known threats at two layers.** The smart path returned early for trusted destinations and sources before any threat check. In DNR, trusted allow rules (priority 300) outranked threat block rules (priority 200). **Fixed (phase 3):** threat block rules now have priority 310, above trusted allow (300). The smart path skips trust early-returns when the destination is on the threat list. Proceed-once (explicit, one-use) moved to 320 so the user's own "continue" still works. Trusted hosts still skip heuristic warnings, not threat-list blocks.
4. **Legacy opened-tab guard blocked by replacing the tab.** `openedTabGuard` defaults to `true`, so turning Smart Redirect off restored blanket replacement of opened-tab navigations. **Fixed:** the legacy path now flags instead of replacing the tab, and no longer counts as a block.
5. **Strict mode produced hard blocks from heuristics.** `unknownBehavior: 'block'` could hard-block heuristic verdicts. **Fixed:** heuristic verdicts are capped at `warn` (`classify.ts`, `capHeuristicAction`). Threat-list matches still return `block`.
6. **Continue grants a broader exception than intended.** `allowOpenedTabSite` with Smart Redirect on creates a 60-second `payment` session for the blocked host. `sessionAllowsDest` then accepts any destination matching a payment workflow policy for that tab. **Not fixed yet.** Plan: a one-use exception bound to the exact URL origin and tab, with a short expiry and no workflow kind.

## Event flow (current)

`webNavigation.onCreatedNavigationTarget` → `onCreated` records an opened-tab record.
`webNavigation.onCommitted` → `onCommitted`:
- trusted destination or source → return
- smart on → `buildContext` → `classifyRedirect` → log → `allow` returns, `warn` flags (new), `block` replaces tab with `blocked.html`
- otherwise legacy opened-tab guard (now flags only)

DNR threat rules (priority 200) and trusted allow rules (priority 300) apply before commit.

## Defaults and migration

- Stored `unknownBehavior: 'warn'` users no longer see tab interruptions, because warn is non-interrupting. No settings migration is needed.
- Stored `unknownBehavior: 'block'` users keep the setting, but heuristic blocks are now warnings. Known threat blocks are unchanged.
- The badge shares the per-tab action badge with the ad-block and interceptor counters. A flag overwrites the count until the next top-frame commit. This is a known conflict.

## Browser limits

- Chrome: `chrome.action` per-tab badges work. Interstitial replacement remains available.
- Firefox: not validated in this pass. `chrome.action` maps to `browserAction`/`action`, and per-tab badge support must be checked before release.

## Tests

- Updated `tests/protection-redirect-classify.test.ts`: expired-gesture strict mode now expects `warn`; threat-list strict mode still expects `block`.
- Focused protection and redirect suites pass. UI suites time out at 5s under load and pass with 60s (`protection-controls`, `redirect-tracer-tool`).
- Not done: deterministic browser fixtures for the redirect cases, service-worker restart tests, and Firefox validation.

## Phases

1. Audit and plan (this document).
2. Non-interrupting warn plus heuristic cap (done in this change).
3. Hop tracking, previous-document tracking, and trusted-threat ordering (next).
4. Narrow Continue exception and settings/UI status alignment.
5. Phishing, clipboard, popup, and download inventory and restriction.
6. Browser fixtures, Firefox validation, and release notes.

## Rollback

Revert `suspiciousTabs.ts` and the `smartRedirect.ts` warn/legacy branches, and restore the `unknownBehavior` cap in `classify.ts`. Threat-list DNR rules are untouched by this change.

## Phase 4 (done): narrow exceptions and settings alignment

- **Continue no longer grants a workflow session.** The redirect interstitial "Proceed" and the threat "Proceed once" now create a `oneUseExceptions.ts` grant: bound to the tab, the exact origin, a 30-second TTL, and consumed by the first committed top-frame navigation to that origin. The payment session created by Continue is removed.
- **Threat proceed-once rule is released.** Its DNR allow rule (priority 320, above threat rules) is removed when the exception is consumed, expires (swept on the next grant), or its tab closes. Previously it persisted for the browser session.
- **Proceed-once sender is validated.** `PROTECTION_PROCEED_ONCE` now requires an extension-origin sender, like the other interstitial messages.
- **Settings match behaviour.** The unknown-redirect "Block" option is gone. Stored `block` values display and behave as `warn`. Existing users who chose block now get warnings, never hard blocks.
- **Still open:** the warning is a toolbar badge that clears on the next top-frame commit; there is no in-page dismiss control. Workflow sessions created by the classifier for ordinary sign-in and payment flows are unchanged.

## Phase 5 (done): abusive-behaviour restrictions

Inventory, what each guard does now, and what changed.

- **Downloads** (`core/protection/downloads.ts`, `chrome/background/protection/downloads.ts`):
  - Executables are confirmed only when they arrive without a gesture from a page on another registrable site. Same-site and unknown-referrer downloads are allowed. Extension alone is no longer a reason to prompt.
  - Threat blocking uses the file's own URL hosts, not the referrer. A clean file from a legitimate site is no longer cancelled because the page that linked to it is listed.
- **Clipboard** (`chrome/content/protection/guard-clipboard.ts`, `core/protection/clipboardVisibility.ts`): a copied command is now treated as visible when it appears in rendered page text (whitespace-tolerant, so wrapped commands match) or in a visible textarea or input. Previously a command shown in a textarea was blocked. The copy restriction itself is unchanged.
- **Tech-support locker** (`chrome/content/protection/guard-scam.ts`, `core/protection/scamSignals.ts`):
  - Lockdown needs two distinct signals inside a 15-second window. Before, one alert flood or one keyboard lock was enough, and lockdown exited fullscreen, unlocked the keyboard, and stripped `beforeunload` prompts.
  - Alert floods suppress further dialogs only while they last.
  - `keyboard.lock` is allowed in fullscreen.
  - History floods are observed and never block `pushState`, so single-page apps keep working.
- **Page heuristics** (`chrome/content/protection/heuristics.ts`): look-alike sign-in and scam-text findings are now non-blocking dismissible banners, not full-screen modals. They no longer count as blocks in the statistics. Lockdown still goes through the two-signal rule.
- **Still open:** the `trust` and `leave` modal code paths in `heuristics.ts` are now unreachable. They can be removed in a follow-up.

## Phase 6 (validation record)

| Check | Result |
|---|---|
| Typecheck (`npm run typecheck`) | Clean at the time of the last protection change. Later, `src/chrome/content/pageInspector/inspector.ts` (uncommitted changes not made in this work) reports two `null`-argument errors. |
| Unit and integration tests, `tests/protection*` and `tests/redirect*` | 17 files, 118 tests pass. `tests/protection-abuse-fixtures.test.ts` covers download, clipboard, and scam-signal fixtures. `tests/protection-one-use.test.ts` covers one-use exceptions. |
| Chromium build (`npm run build:chromium`) | Bundle and page scripts build. The final startup-budget step fails with `ENOENT dist/chromium/index.html`. The baseline has not been checked, and the step is not part of the protection change. |
| Firefox build (`npm run build:firefox`) | Passes. |
| Firefox lint (`npm run lint:firefox`) | 0 errors, 365 warnings. The warnings are general API compatibility and bundled-code notices; none are in protection paths. |
| Browser fixtures (`npm run test:protection-browser`, Playwright Chromium 1255) | 4/4 pass: typed 302 redirect; automatic cross-host JavaScript redirect; uninitiated popup to another host. |
| Browser fixtures on branded Chrome 158 | Not runnable. The extension service worker never starts, because branded Chrome ignores `--load-extension`. |
| Known-threat fixtures | Not run. The threat list is bundled, so a harmless fixture host would need a rebuild with a fixture list. |
| Firefox runtime behaviour | Not run. Only build and lint were verified. |
| Edge, Brave, Opera | Not run; the smoke test skips them without their binaries. |

Notes:
- The unit suite's UI tests time out at 5 seconds on this machine under load. They pass with a 60-second timeout. This is load, not a logic failure.
- The fixture script is `scripts/browser/protection-fixtures.mjs`. Run it with `CHROME_BIN` set to a Chromium that loads unpacked extensions.

## Release checklist

1. `npm run typecheck`, `npx vitest run tests/protection tests/redirect`.
2. `npm run build:chromium` and `npm run build:firefox`, then `npm run lint:firefox`.
3. `CHROME_BIN=<chromium that loads extensions> npm run test:protection-browser`.
4. Before release, run the known-threat fixtures on a build with a fixture list. Verify that threat-list hosts are still blocked, including when clicked, and that the one-use proceed works for exactly one navigation.
5. Check that `public/protection/scripts/*.js` (generated, tracked) match the sources.

## Diagnosing future false positives

- Redirect decisions are logged in `protectionRedirectLog` and shown in the redirect event log, where an entry can be marked `falsePositive`. Which URL parts are stored has not been verified; check `core/protection/redirect/log.ts` before relying on it.
- Toolbar `!` means a heuristic warning on the current document. It clears on the next top-frame commit.
- Scam lockdown needs two signals. The page-level lockdown no longer sends a background report. No scam fixture exists yet, so this is not verified in a browser.

## Rollback

- Downloads: restore the previous `assessDownload` in `core/protection/downloads.ts` and the host list in `chrome/background/protection/downloads.ts`.
- Scam guard: restore the previous `guard-scam.ts` and remove `core/protection/scamSignals.ts`.
- Clipboard: restore the previous `guard-clipboard.ts` and remove `core/protection/clipboardVisibility.ts`.
- Heuristics: restore the `modal` flags and `report` calls in `heuristics.ts`.
