# Mind Map: Phase 1 engine decision

Engine: Mind Elixir Core, tag `v6.1.0`, commit `afdc78618b881646aaaa6cb254780db0dff4fc0e` (MIT).

## Decision

Vendor a trimmed snapshot of `src/` under `vendor/mind-elixir/` with a lock file, and wrap it through
the `@mindelixir/*` overlay alias. An exact npm pin (`mind-elixir@6.1.0`) stays the fallback.

## Evidence (read from the pinned source)

- Runtime imports: the core has no external runtime dependency. The only non-relative import is
  `../package.json` (for `version`). `dev*.ts`, `exampleData/`, `branchTests.ts`, and `docs.ts` are dev-only and
  are excluded from the snapshot. `katex` and `marked` are used only by dev files.
- Unknown node fields: `NodeObj` declares `metadata?: M` and `note?: string` as generic extension fields.
  `getData()` returns `JSON.parse(getDataString())` (`src/interact.ts`), a JSON copy with `parent` links removed
  by `stringifyData`. `metadata` and `note` therefore survive serialization, and the copy has no cycles.
  The adapter still never reads or writes `parent`. (An earlier note here said `getData()` returned live
  objects; the source shows it does not.)
- Styles: `shapeTpc` (`src/utils/dom.ts`) copies only the `style` keys the engine receives, and the type allows
  just `fontSize`, `fontFamily`, `color`, `background`, `fontWeight`, `width`, `border`, `textDecoration`.
  Arbitrary CSS is not applied, which keeps style input safe.
- Injection points: `dangerouslySetInnerHTML` sets `innerHTML` (the adapter strips it from input); the `markdown`
  option sets topic `innerHTML` (we never enable it); `hyperLink` is set as an anchor `href` with no scheme check
  (we allowlist schemes); `icons` are escaped with `encodeHTML`.
- Images: `imageProxy` is applied to `image.url` before it becomes `img.src`, so remote URLs can be blocked there.
- Keyboard: `KeypressOptions` entries override built-in handlers (the built-in map is spread first, user options
  last). Ctrl+K can be overridden this way.
- Undo: operation journal with `clearHistory`, which `focusNode` calls. Focus mode therefore resets history
  (Phase 10 must address this).
- Custom ids: `NodeObj.id` is a plain string (`Uid = string`), used as `dataset.nodeid = 'me' + id`. Our ids match
  `^[A-Za-z0-9_-]{1,64}$`, which is safe for that selector.

## Not measured in this session

Runtime benchmarks (500 / 2,000 / 5,000 topics, heap after 100 undo steps, PNG export on our instance) need a
built extension and a browser. They are not run here. They are scheduled as the Phase 15 performance report, and
the topic ceiling stays undocumented until they run.

## Open items carried into later phases

- SVG export: not found in core source (Phase 14b, after verification).
- Undo entry cap: none found in source (Phase 5 adds an app-level cap).
- Focus-mode history reset (Phase 10): resolved, see "Presentation mode" below.

## Presentation mode (Phase 10)

- Entering saves pending edits, calls `focusNode` on the selected topic (or the root), turns `editable` off,
  and requests fullscreen.
- The engine renders only the focused subtree while `isFocusMode` is true. The editor therefore ignores engine
  change events in that state, pauses autosave, disables toolbar, import, and export, and never reads the
  document.
- Leaving (Exit button, Escape, or the browser leaving fullscreen) reloads the map from storage. Edits typed
  during the presentation are discarded, and the undo history starts empty. This is shown in the banner.
- Not verified in a browser in this session: that `editable = false` blocks every keyboard edit path. The
  reload-on-exit rule keeps stored data correct either way.

## Image and PDF export (Phase 14)

- OPML export and import, and read-only FreeMind (.mm) import: implemented with DOMParser and no new dependency. DTDs and entity declarations are rejected before parsing. Imported text is validated through the same JSON path as every other format.
- PDF: implemented as a text outline with jsPDF, which is already a project dependency. The canvas is not rasterised, so layout, relations and colours are reported as losses.
- PNG, JPEG and WEBP: not implemented. They need a DOM-to-image rasterizer, which is a new dependency. The decision was to skip them for now.
- XMind and SVG: Release 3, not started.

## Release gates (Phase 15)

- Passing in this session: typecheck, mind-map lint, build:chromium, build:firefox, lint:firefox (exit 0, warnings only), measure-build, and the mind-map and registry suites (248 tests).
- Full itest run: 322 files passed and 12 failed. The 20 failures in adblock, context-menu, editor-ui, file-toolkit, form-autofill, layout-wireframe, palette-generator, react-devtools and vendor/mobile-simulator popup also fail on a clean checkout of HEAD, so they predate the mind-map work. tool-render passes alone and only timed out under full-suite load.
- Repo-wide 
pm run lint exits 1 because of existing errors in other tools. No lint error is in a mind-map file.
- scripts/browser/mind-map-e2e.mjs (
pm run test:mindmap-browser) skips unless CHROME_BIN, EDGE_BIN or BRAVE_BIN is set. It has not been run against a real browser.
- Not verified: presentation mode, relation editing and find in a real browser. Firefox smoke testing has not been run.
- Eval scan of dist/chromium: no matches in mind-map chunks. Matches exist only in pre-existing bundles (useSelectorStudio, main.js, wppconnect-wa).
- Performance benchmarks at 500, 2000 and 5000 topics have not been run. These remain Phase 1 benchmark gaps.
