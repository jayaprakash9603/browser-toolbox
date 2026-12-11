#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
import http from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const targetDir = join(root, 'dist', 'chromium')
const executablePath = process.env.CHROME_BIN

if (!executablePath) {
  console.log('protection-fixtures: skipped (set CHROME_BIN to a Chromium build that loads unpacked extensions)')
  process.exit(0)
}
if (!existsSync(join(targetDir, 'manifest.json'))) {
  throw new Error('Build the Chromium target first with npm run build:chromium.')
}

const results = []
let port = 0

function page(body) {
  return `<!doctype html><meta charset="utf-8"><title>fixture</title><body>${body}</body>`
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://fixture')
  const landing = `http://127.0.0.1:${port}/landing`
  const popup = `http://127.0.0.1:${port}/popup`
  if (pathname === '/redirect-302') {
    res.writeHead(302, { Location: landing })
    return res.end()
  }
  if (pathname === '/js-redirect') {
    res.writeHead(200, { 'content-type': 'text/html' })
    return res.end(page(`<script>setTimeout(() => location.replace(${JSON.stringify(landing)}), 300)</script>`))
  }
  if (pathname === '/open-popup') {
    res.writeHead(200, { 'content-type': 'text/html' })
    return res.end(page(`<script>setTimeout(() => window.open(${JSON.stringify(popup)}, '_blank'), 200)</script>`))
  }
  if (pathname === '/landing' || pathname === '/popup') {
    res.writeHead(200, { 'content-type': 'text/html' })
    return res.end(page(`ok ${pathname}`))
  }
  res.writeHead(404)
  res.end()
})

async function listen() {
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen))
  port = server.address().port
}

function record(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`)
}

async function enableProtection(context) {
  let [worker] = context.serviceWorkers()
  if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 30_000 })
  const readback = await worker.evaluate(async () => {
    const current = (await chrome.storage.local.get('protection')).protection ?? {}
    const next = {
      ...current,
      enabled: true,
      openedTabGuard: true,
      redirectProtection: { ...(current.redirectProtection ?? {}), enabled: true, unknownBehavior: 'warn' },
    }
    await chrome.storage.local.set({ protection: next })
    return (await chrome.storage.local.get('protection')).protection
  })
  return readback?.enabled === true && readback?.redirectProtection?.enabled === true
}

async function runScenarios(context) {
  const startUrl = (path) => `http://localhost:${port}${path}`

  const ordinary = await context.newPage()
  await ordinary.goto(startUrl('/redirect-302'))
  await ordinary.waitForURL(/127\.0\.0\.1:\d+\/landing/, { timeout: 15_000 })
  record(
    'typed-origin 302 redirect lands on the destination',
    !ordinary.url().startsWith('chrome-extension://'),
    ordinary.url(),
  )

  const automatic = await context.newPage()
  await automatic.goto(startUrl('/js-redirect'))
  await automatic.waitForURL(/127\.0\.0\.1:\d+\/landing/, { timeout: 15_000 })
  await automatic.waitForTimeout(800)
  record(
    'automatic cross-host JavaScript redirect is not replaced by an interstitial',
    automatic.url().includes('/landing') && !automatic.url().startsWith('chrome-extension://'),
    automatic.url(),
  )

  const opener = await context.newPage()
  const opened = context.waitForEvent('page', { timeout: 15_000, predicate: (candidate) => candidate !== opener })
  await opener.goto(startUrl('/open-popup'))
  const popupPage = await opened
  await popupPage.waitForURL(/127\.0\.0\.1:\d+\/popup/, { timeout: 15_000 }).catch(() => {})
  await popupPage.waitForTimeout(800)
  record(
    'uninitiated popup to another host stays on its page (no tab replacement)',
    popupPage.url().includes('/popup') && !popupPage.url().startsWith('chrome-extension://'),
    popupPage.url(),
  )
}

async function main() {
  await listen()
  const manifest = JSON.parse(readFileSync(join(targetDir, 'manifest.json'), 'utf8'))
  console.log(`protection-fixtures: extension ${manifest.version}, fixture server on port ${port}`)

  const context = await chromium.launchPersistentContext('', {
    executablePath,
    headless: process.env.BROWSER_SMOKE_HEADFUL !== '1',
    args: [`--disable-extensions-except=${targetDir}`, `--load-extension=${targetDir}`],
  })
  try {
    const enabled = await enableProtection(context)
    record('protection enabled in storage with smart redirect on', enabled)
    if (enabled) await runScenarios(context)
  } finally {
    await context.close()
    server.close()
  }

  const failed = results.filter((item) => !item.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((error) => {
  console.error(error)
  server.close()
  process.exit(1)
})
