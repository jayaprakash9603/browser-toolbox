#!/usr/bin/env node
// End-to-end check of Web Notes against the built Chromium extension, using real mouse input.
// Usage: npm run build:chromium && node scripts/browser/web-notes-e2e.mjs [--headful]
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const extensionDir = join(root, 'dist', 'chromium')
const headful = process.argv.includes('--headful') || process.env.WEB_NOTES_E2E_HEADFUL === '1'
const only = process.env.WEB_NOTES_E2E_ONLY?.split(',').map((item) => item.trim())

if (!existsSync(join(extensionDir, 'manifest.json'))) {
  throw new Error('Build the Chromium target first with npm run build:chromium.')
}

const PAGE_ONE = `
<h1 id="hero">Every Calculator You Need</h1>
<p id="p1">React is a JavaScript library for building user interfaces and composing complex screens.</p>
<p id="p2">Components are reusable UI elements that accept props and return predictable markup.</p>
<p id="p3">React uses a virtual DOM to batch updates and minimize direct manipulation of nodes.</p>
<p id="p4">Hooks let function components use state and lifecycle features without writing classes.</p>
<p id="p5">This plain paragraph exists only for copy testing and never receives any comment at all.</p>
<p id="p6">Line one of a multi line block.<br>Line two continues the same block of text here.</p>`

const PAGE_TWO = `
<h1 id="hero">Page Two</h1>
<p id="q1">Vue is a progressive framework for building user interfaces on the modern web.</p>
<p id="q2">Angular is a platform for building mobile and desktop web applications at scale.</p>`

function html(path) {
  const body = path.startsWith('/spa/two') ? PAGE_TWO : PAGE_ONE
  return `<!doctype html><html><head><meta charset="utf-8"><title>${path.startsWith('/spa/two') ? 'Two' : 'One'}</title>
<style>body{font:18px/1.6 system-ui,sans-serif;max-width:760px;margin:32px auto;padding:0 16px}h1{font-size:48px;line-height:1.1}p{margin:28px 0}</style>
</head><body><nav><a href="/spa/two" id="spa">Page two</a> · <a href="/" id="home">Home</a></nav><main id="app">${body}</main>
<script>
function go(path, body, title){ history.pushState({}, '', path); document.getElementById('app').innerHTML = body; document.title = title }
document.getElementById('spa').addEventListener('click', function(e){ e.preventDefault(); go('/spa/two', ${JSON.stringify(PAGE_TWO)}, 'Two') })
document.getElementById('home').addEventListener('click', function(e){ e.preventDefault(); go('/', ${JSON.stringify(PAGE_ONE)}, 'One') })
</script></body></html>`
}

const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(html(req.url ?? '/'))
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`

const profile = mkdtempSync(join(tmpdir(), 'wn-e2e-'))
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: !headful,
  viewport: { width: 1280, height: 860 },
  args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
})

const results = []
const consoleLines = []
const shotsDir = mkdtempSync(join(tmpdir(), 'wn-e2e-shots-'))

function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms))
}

async function waitFor(check, label, timeout = 6000) {
  const start = Date.now()
  let last
  while (Date.now() - start < timeout) {
    last = await check()
    if (last) return last
    await sleep(60)
  }
  throw new Error(`Timed out waiting for ${label}`)
}

let worker = context.serviceWorkers()[0]
if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 30_000 })

async function storage() {
  return worker.evaluate(() => chrome.storage.local.get(null))
}

async function savedComments() {
  const all = await storage()
  return Object.entries(all)
    .filter(([key]) => key.startsWith('toolbox.webNotes.page.'))
    .flatMap(([, value]) => value.comments ?? [])
    .filter((item) => !item.isDeleted)
}

async function patchSettings(patch) {
  await worker.evaluate(async (next) => {
    const key = 'toolbox.webNotes.settings'
    const current = (await chrome.storage.local.get(key))[key] ?? {}
    await chrome.storage.local.set({ [key]: { ...current, ...next } })
  }, patch)
}

const page = await context.newPage()
page.on('console', (message) => {
  const text = message.text()
  if (text.includes('[WebNotes]') || message.type() === 'error') consoleLines.push(`${message.type()}: ${text}`)
})
page.on('pageerror', (error) => consoleLines.push(`pageerror: ${error.message}`))

function overlay() {
  return page.frames().find((frame) => frame.url().includes('web-notes.html')) ?? null
}

async function overlayLocator(selector) {
  const frame = await waitFor(() => overlay(), 'overlay frame')
  return frame.locator(selector)
}

async function phrasePoints(id, phrase) {
  return page.evaluate(
    ([elementId, text]) => {
      const element = document.getElementById(elementId)
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      let node
      while ((node = walker.nextNode())) {
        const index = node.data.indexOf(text)
        if (index < 0) continue
        const range = document.createRange()
        range.setStart(node, index)
        range.setEnd(node, index + 1)
        const first = range.getBoundingClientRect()
        range.setStart(node, index + text.length - 1)
        range.setEnd(node, index + text.length)
        const last = range.getBoundingClientRect()
        return {
          x1: first.left + 0.5,
          y1: first.top + first.height / 2,
          x2: last.right - 0.5,
          y2: last.top + last.height / 2,
        }
      }
      return null
    },
    [id, phrase],
  )
}

async function dragSelect(id, phrase, endId, endPhrase) {
  await page.evaluate((elementId) => document.getElementById(elementId)?.scrollIntoView({ block: 'center' }), id)
  await sleep(120)
  const from = await phrasePoints(id, phrase)
  const to = endId ? await phrasePoints(endId, endPhrase) : from
  if (!from || !to) throw new Error(`phrase not found: ${phrase}`)
  await page.mouse.move(from.x1 - 1, from.y1, { steps: 4 })
  await sleep(30)
  await page.mouse.down()
  await page.mouse.move((from.x1 + to.x2) / 2, (from.y1 + to.y2) / 2, { steps: 6 })
  await page.mouse.move(to.x2 + 1, to.y2, { steps: 6 })
  await page.mouse.up()
  return page.evaluate(() => window.getSelection()?.toString() ?? '')
}

async function clickInOverlay(selector) {
  const target = (await overlayLocator(selector)).first()
  await target.waitFor({ state: 'visible', timeout: 5000 })
  const box = await target.boundingBox()
  if (!box) throw new Error(`no box for ${selector}`)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 })
  await sleep(40)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

async function visibleInOverlay(selector) {
  const frame = overlay()
  if (!frame) return false
  return frame
    .locator(selector)
    .first()
    .isVisible()
    .catch(() => false)
}

async function addComment(id, phrase, content) {
  const selected = await dragSelect(id, phrase)
  if (!selected.includes(phrase.slice(1, -1))) throw new Error(`native selection mismatch: "${selected}"`)
  await waitFor(() => visibleInOverlay('[data-wn-ui="toolbar"]'), `toolbar after selecting "${phrase}"`)
  await clickInOverlay('[data-wn-ui="toolbar"] button')
  await waitFor(() => visibleInOverlay('[data-wn-ui="composer"] textarea'), 'composer')
  await clickInOverlay('[data-wn-ui="composer"] textarea')
  await page.keyboard.type(content)
  await clickInOverlay('[data-wn-ui="composer"] button[type="submit"]')
  await waitFor(async () => (await savedComments()).some((item) => item.content === content), `saved "${content}"`)
  await waitFor(async () => !(await visibleInOverlay('[data-wn-ui="composer"]')), 'composer closed')
}

async function highlightRangeCount() {
  return page.evaluate(() => {
    let total = 0
    for (const name of ['tbx-web-notes', 'tbx-web-notes-active']) total += CSS.highlights.get(name)?.size ?? 0
    return total
  })
}

async function hostCount() {
  return page.evaluate(() => document.querySelectorAll('#one-panel-web-notes-host').length)
}

async function run(name, body) {
  if (only && !only.some((item) => name.startsWith(item))) return
  const started = Date.now()
  try {
    await body()
    results.push({ name, ok: true, ms: Date.now() - started })
    console.log(`PASS ${name}`)
  } catch (error) {
    results.push({ name, ok: false, error: error.message })
    console.log(`FAIL ${name}: ${error.message}`)
    await page.screenshot({ path: join(tmpdir(), `wn-e2e-${name.replace(/\W+/g, '-')}.png`) }).catch(() => undefined)
  }
}

await patchSettings({ enabled: true, inPageCommentsVisible: false, floatingSidebarEnabled: true })
await page.goto(`${origin}/`, { waitUntil: 'load' })
await sleep(800)

await run('01 normal selection + copy + select all', async () => {
  const selected = await dragSelect('p5', 'plain paragraph exists only')
  if (!selected.includes('plain paragraph exists only')) throw new Error(`selection was "${selected}"`)
  await sleep(300)
  const still = await page.evaluate(() => window.getSelection()?.toString() ?? '')
  if (still !== selected) throw new Error('selection changed after extension reacted')
  const multi = await dragSelect('p1', 'React is', 'p3', 'virtual DOM')
  if (!multi.includes('Components are reusable')) throw new Error(`multi-paragraph selection failed: "${multi}"`)
  const multiLine = await dragSelect('p6', 'one of a multi', 'p6', 'Line two continues')
  if (!multiLine.includes('Line two')) throw new Error(`multi-line selection failed: "${multiLine}"`)
  await page.mouse.click(5, 5)
  await page.keyboard.press('Control+A')
  const all = await page.evaluate(() => window.getSelection()?.toString().length ?? 0)
  if (all < 200) throw new Error('Ctrl+A did not select the document')
  await page.mouse.click(5, 5)
})

await run('08 floating icon visible with zero comments', async () => {
  await patchSettings({ inPageCommentsVisible: true, floatingSidebarEnabled: true })
  await waitFor(() => visibleInOverlay('[data-wn-ui="launcher"]'), 'launcher with no comments')
  if ((await hostCount()) !== 1) throw new Error(`host count ${await hostCount()}`)
})

await run('02-05 continuous comments without reload', async () => {
  await addComment('p1', 'JavaScript library for building', 'Understand its core concepts.')
  await addComment('p2', 'reusable UI elements', 'Compare functional and class components.')
  await addComment('p3', 'virtual DOM to batch', 'Research its rendering behavior.')
  await page.keyboard.press('Control+A')
  const all = await page.evaluate(() => window.getSelection()?.toString().length ?? 0)
  if (all < 200) throw new Error('Ctrl+A right after saving did not select the page')
  await page.mouse.click(5, 5)
  const saved = await savedComments()
  if (saved.length !== 3) throw new Error(`expected 3 comments, got ${saved.length}`)
  const anchors = new Set(saved.map((item) => item.anchor?.exactText))
  if (anchors.size !== 3) throw new Error('anchors are not independent')
  const selected = await dragSelect('p5', 'only for copy testing')
  if (!selected.includes('only for copy testing')) throw new Error('selection after comments failed')
  await waitFor(() => visibleInOverlay('[data-wn-ui="toolbar"]'), 'toolbar for a fourth selection')
  await page.mouse.click(5, 5)
})

await run('06 hover shows only the comment', async () => {
  await page.mouse.click(5, 5)
  await page.evaluate(() => document.getElementById('p2')?.scrollIntoView({ block: 'center' }))
  await sleep(250)
  const point = await phrasePoints('p2', 'reusable UI elements')
  await page.mouse.move(point.x1 + 20, point.y1, { steps: 4 })
  await waitFor(() => visibleInOverlay('[data-wn-ui="hover-preview"]'), 'hover preview')
  const text = await (await overlayLocator('[data-wn-ui="hover-preview"]')).first().innerText()
  if (!text.includes('Compare functional and class components.')) throw new Error(`preview text "${text}"`)
  if (text.includes('reusable UI elements')) throw new Error('preview repeats the selected text')
  const selection = await page.evaluate(() => window.getSelection()?.toString() ?? '')
  if (selection) throw new Error(`hover created a selection "${selection}"`)
  await page.screenshot({ path: join(shotsDir, 'hover-preview.png') })
  if (await visibleInOverlay('[data-wn-ui="sidebar"]')) throw new Error('hover opened the sidebar')
  await page.mouse.move(5, 400, { steps: 3 })
  await waitFor(async () => !(await visibleInOverlay('[data-wn-ui="hover-preview"]')), 'hover preview hidden')
})

await run('12 selection starting on a commented highlight', async () => {
  const selected = await dragSelect('p2', 'Components are reusable UI')
  if (!selected.includes('Components are reusable')) throw new Error(`selection over highlight failed: "${selected}"`)
  await waitFor(() => visibleInOverlay('[data-wn-ui="toolbar"]'), 'toolbar over existing highlight')
  await page.mouse.click(5, 5)
})

await run('07 sidebar click scrolls to and activates anchor', async () => {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await sleep(150)
  const over = await phrasePoints('p1', 'JavaScript library for building')
  await page.mouse.move(over.x1 + 12, over.y1, { steps: 3 })
  await waitFor(() => visibleInOverlay('[data-wn-ui="hover-preview"]'), 'hover before entering the overlay')
  await clickInOverlay('[data-wn-ui="launcher"]')
  await waitFor(() => visibleInOverlay('[data-wn-ui="sidebar"]'), 'sidebar open')
  for (const content of ['Understand its core concepts.', 'Research its rendering behavior.']) {
    await clickInOverlay(`[data-wn-ui="sidebar"] article:has-text("${content}")`)
    const frame = await waitFor(() => overlay(), 'overlay for active card')
    await waitFor(
      () => frame.locator(`article:has-text("${content}")`).evaluate((el) => el.className.includes('ring-2')),
      'active comment card in sidebar',
    )
    const id = content.startsWith('Understand') ? 'p1' : 'p3'
    await waitFor(
      () =>
        page.evaluate((elementId) => {
          const rect = document.getElementById(elementId).getBoundingClientRect()
          return rect.top >= 0 && rect.bottom <= window.innerHeight
        }, id),
      `scrolled to ${id}`,
    )
    const selection = await page.evaluate(() => window.getSelection()?.toString() ?? '')
    if (selection) throw new Error('sidebar click created a native selection')
    await page.screenshot({ path: join(shotsDir, `sidebar-active-${id}.png`) })
    const painted = await page.evaluate(
      () => (CSS.highlights.get('tbx-web-notes')?.size ?? 0) + (CSS.highlights.get('tbx-web-notes-active')?.size ?? 0),
    )
    if (painted !== 0) throw new Error('a custom highlight layer is still painted while using the sidebar')
  }
  const selected = await dragSelect('p4', 'function components use state')
  if (!selected.includes('function components use state')) throw new Error('selection after sidebar click failed')
  await waitFor(() => visibleInOverlay('[data-wn-ui="toolbar"]'), 'toolbar after sidebar click')
  await page.mouse.click(5, 5)
  await clickInOverlay('[data-wn-ui="sidebar"] button[aria-label="Collapse"]').catch(async () => {
    await clickInOverlay('[data-wn-ui="sidebar"] header button:nth-last-child(2)')
  })
  await waitFor(async () => !(await visibleInOverlay('[data-wn-ui="sidebar"]')), 'sidebar collapsed')
  await waitFor(() => visibleInOverlay('[data-wn-ui="launcher"]'), 'launcher after collapse')
})

await run('09 reload restores and keeps commenting', async () => {
  await page.reload({ waitUntil: 'load' })
  await waitFor(() => visibleInOverlay('[data-wn-ui="launcher"]'), 'launcher after reload')
  if ((await hostCount()) !== 1) throw new Error('duplicate host after reload')
  await addComment('p4', 'lifecycle features without', 'Hooks note after reload.')
  await addComment('p5', 'copy testing and never', 'Second after reload.')
  const saved = await savedComments()
  if (saved.length !== 5) throw new Error(`expected 5 comments, got ${saved.length}`)
})

await run('10 SPA navigation', async () => {
  await page.mouse.click(5, 5)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.click('#spa')
  await sleep(1500)
  if ((await hostCount()) !== 1) throw new Error('duplicate host after SPA nav')
  await addComment('q1', 'progressive framework', 'Vue note on page two.')
  const saved = await savedComments()
  const two = saved.filter((item) => item.content === 'Vue note on page two.')
  if (two.length !== 1) throw new Error('page two comment missing')
  await page.click('#home')
  await sleep(1500)
  await waitFor(() => visibleInOverlay('[data-wn-ui="launcher"]'), 'launcher after SPA back')
  const count = await (await overlayLocator('[data-wn-ui="launcher"]')).first().innerText()
  if (!count.includes('5')) throw new Error(`launcher count after nav back "${count}"`)
  await addComment('p6', 'Line two continues', 'Comment after SPA back.')
})

await run('11 feature disabled then re-enabled', async () => {
  await patchSettings({ enabled: false })
  await waitFor(async () => (await hostCount()) === 0, 'host removed when disabled')
  if ((await highlightRangeCount()) !== 0) throw new Error('highlights remain while disabled')
  const kept = await savedComments()
  if (kept.length !== 7) throw new Error(`storage lost comments: ${kept.length}`)
  await patchSettings({ enabled: true })
  await waitFor(() => visibleInOverlay('[data-wn-ui="launcher"]'), 'launcher after re-enable')
  await addComment('p1', 'composing complex screens', 'After re-enable.')
})

await run('05b floating icon setting is independent', async () => {
  await patchSettings({ floatingSidebarEnabled: false })
  await waitFor(async () => !(await visibleInOverlay('[data-wn-ui="launcher"]')), 'launcher hidden by setting')
  const selected = await dragSelect('p3', 'minimize direct manipulation')
  if (!selected) throw new Error('selection failed with icon disabled')
  await waitFor(() => visibleInOverlay('[data-wn-ui="toolbar"]'), 'toolbar still works without icon')
  await page.mouse.click(5, 5)
  const settings = (await storage())['toolbox.webNotes.settings']
  if (!settings.contextMenuEnabled || !settings.selectionToolbarEnabled) throw new Error('other settings changed')
  await patchSettings({ floatingSidebarEnabled: true })
  await waitFor(() => visibleInOverlay('[data-wn-ui="launcher"]'), 'launcher back')
})

await run('hide comments removes launcher and highlights', async () => {
  await patchSettings({ inPageCommentsVisible: false })
  await waitFor(async () => !(await visibleInOverlay('[data-wn-ui="launcher"]')), 'launcher hidden')
  await waitFor(async () => !(await visibleInOverlay('[data-wn-ui="sidebar"]')), 'sidebar hidden')
  await waitFor(async () => (await highlightRangeCount()) === 0, 'highlights cleared')
  const kept = await savedComments()
  if (kept.length < 3) throw new Error(`comments lost from storage: ${kept.length}`)
  await page.mouse.move(5, 5)
  const over = await phrasePoints('p1', 'JavaScript library')
  await page.mouse.move(over.x1 + 8, over.y1)
  await sleep(400)
  if (await visibleInOverlay('[data-wn-ui="hover-preview"]')) throw new Error('hover preview shown while hidden')
  await patchSettings({ inPageCommentsVisible: true })
  await waitFor(() => visibleInOverlay('[data-wn-ui="launcher"]'), 'launcher after show comments')
})

await run('13 stale host from an old context is replaced', async () => {
  // Playwright cannot revive an unpacked extension after chrome.runtime.reload(); plant the leftover host instead.
  await page.mouse.click(5, 5)
  await patchSettings({ enabled: false })
  await waitFor(async () => (await hostCount()) === 0, 'host removed')
  await page.evaluate(() => {
    const stale = document.createElement('div')
    stale.id = 'one-panel-web-notes-host'
    stale.attachShadow({ mode: 'open' }).innerHTML = '<iframe src="about:blank"></iframe>'
    document.documentElement.appendChild(stale)
  })
  await patchSettings({ enabled: true })
  await waitFor(
    () =>
      page.evaluate(() => Boolean(document.getElementById('one-panel-web-notes-host')?.getAttribute('data-owner'))),
    'owned host replaces stale host',
  )
  if ((await hostCount()) !== 1) throw new Error('duplicate host after replacement')
  await addComment('p2', 'accept props and return', 'After stale host replacement.')
})

console.log(`\nScreenshots: ${shotsDir}`)
console.log('\n' + results.map((item) => `${item.ok ? 'PASS' : 'FAIL'}  ${item.name}${item.error ? ` — ${item.error}` : ''}`).join('\n'))
if (consoleLines.length > 0) console.log('\nConsole:\n' + consoleLines.slice(-40).join('\n'))
await context.close()
server.close()
rmSync(profile, { recursive: true, force: true })
process.exit(results.every((item) => item.ok) ? 0 : 1)
