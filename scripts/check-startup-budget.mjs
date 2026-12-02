import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { serviceWorkerClosure, sidePanelHomeBootClosure, totalBytes } from './build-chunk-graph.mjs'

const dist = process.env.BUILD_OUTPUT_DIR
  ? process.env.BUILD_OUTPUT_DIR
  : join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'chromium')
const assets = join(dist, 'assets')

/** Measured home boot ~986 KB; allow headroom for i18n/catalog growth. */
/** Measured home boot ~1.08 MB after script-studio-core split (was ~986 KB). */
/** ~1.10 MB after the Tasks, Diff, Color picker and Responsive viewer strings joined the boot i18n catalog. */
/** ~1.12 MB once site-access prompts and the HTML bundle strings joined the catalog. */
/** ~1.14 MB after category demo disclosure and related home strings. */
/** ~1.141 MB once the form autofill review strings joined the boot catalog. */
/** ~1.176 MB after Snippets, Tab Sessions and Bookmark Search strings joined the boot catalog. */
/** ~1.180 MB after reading-list / hash-toolkit catalog growth on the home boot i18n chunk. */
/** ~1.186 MB after Element Inspector strings joined the boot i18n catalog. */
/** ~1.188 MB after Technologies header control joined the App shell boot graph. */
/** ~1.191 MB after Selector Studio joined the QA registry and boot catalog. */
/** ~1.288 MB after the five-section home, workspace routing and support strings joined the boot graph. */
/** ~1.303 MB after the clipboard overlay and right-click menu settings strings joined the boot catalog. */
const MAX_HOME_BOOT_JS = 1_310_000
/** After SW leak fix, measured ~423 KB static closure. */
/** ~481 KB measured after interceptor optional-permission wiring in the SW graph. */
/** ~496 KB after form autofill review and global values; service workers cannot lazy-load them. */
/** ~503 KB once the injected form script learned label heuristics, files and date pickers. */
/** ~512 KB with div-built dropdowns, ARIA widgets and contenteditable fields in that script. */
/** ~538 KB after the Reading List menu, request cancel/FormData transport and selection-capture gap fill joined the SW graph. */
/** ~553 KB after HTTP Interceptor API Finder capture (requestBody + observe relay) joined the SW graph. */
/** ~582 KB after Mobile Simulator overlay routing joined the SW graph (dynamic import() is disallowed there). */
/** ~604 KB after Cyber Security Center pause, HTTPS-upgrade DNR and network observer joined the SW graph. */
/** ~608 KB after Screen Recorder floating toolbar, region capture and library messaging joined the SW graph. */
/** ~732 KB after the in-page full simulator bridge (UA rules, tab capture, settings). Service workers cannot import(). */
/** ~785 KB after backend transport, AES refresh-token vault and capability manifest in the SW graph. */
/** ~798 KB after Web Notes storage, menus, inject bootstrap and comment mutations joined the same graph. */
/** ~840 KB on feature/job-assistant-backend with backend transport + Web Notes in one SW graph. */
const MAX_SERVICE_WORKER_JS = 865 * 1024

/** `_gsap` is the cache property GSAP stamps on every target: the tool demos must stay lazy. */
const BANNED_IN_HOME = [/postman-lite/i, /\bcmdk\b/, /\b_gsap\b/]

const BANNED_SW_CHUNK_PREFIX = [/^Tool-/, /^CodeEditor-/]
const BANNED_SW_CONTENT = [/cm-scroller/, /framer-motion/, /js_beautify/, /postman-lite/i]

let failed = false

function fail(msg) {
  console.error(`[startup-budget] ${msg}`)
  failed = true
}

let homeBoot
try {
  homeBoot = sidePanelHomeBootClosure(assets)
} catch (error) {
  fail(`side panel boot graph: ${error.message}`)
  process.exit(1)
}

const homeBytes = totalBytes(homeBoot)
if (homeBytes > MAX_HOME_BOOT_JS) {
  fail(`home boot JS is ${homeBytes} bytes (max ${MAX_HOME_BOOT_JS})`)
}

const homeViolations = []
for (const file of homeBoot.keys()) {
  const text = readFileSync(join(assets, file), 'utf8')
  for (const pattern of BANNED_IN_HOME) {
    if (pattern.test(text)) homeViolations.push(`${file} matches ${pattern}`)
  }
}
if (homeViolations.length) {
  fail(`banned modules in home boot:\n  ${homeViolations.join('\n  ')}`)
}

let swClosure
try {
  swClosure = serviceWorkerClosure(assets)
} catch (error) {
  fail(`service worker graph: ${error.message}`)
  process.exit(1)
}

const swBytes = totalBytes(swClosure)
if (swBytes > MAX_SERVICE_WORKER_JS) {
  fail(`service worker static JS is ${swBytes} bytes (max ${MAX_SERVICE_WORKER_JS})`)
}

for (const file of swClosure.keys()) {
  for (const pattern of BANNED_SW_CHUNK_PREFIX) {
    if (pattern.test(file)) fail(`service worker must not load UI chunk ${file}`)
  }
  const text = readFileSync(join(assets, file), 'utf8')
  for (const pattern of BANNED_SW_CONTENT) {
    if (pattern.test(text))
      fail(`service worker chunk ${file} matches banned UI library ${pattern}`)
  }
}

if (failed) process.exit(1)

console.log(
  `[startup-budget] ok — home boot ${homeBoot.size} chunks / ${homeBytes} bytes; SW ${swClosure.size} chunks / ${swBytes} bytes`,
)
