#!/usr/bin/env node
/**
 * Mind map page smoke test. Loads the built Chromium extension, opens the full-tab mind map page
 * with and without a map id, and fails on uncaught page errors or a blank root.
 *
 * Skipped unless a Chromium-family binary is provided, for example:
 *   CHROME_BIN="C:\Program Files\Google\Chrome\Application\chrome.exe" npm run test:mindmap-browser
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const targetDir = join(root, 'dist', 'chromium')
const executablePath = process.env.CHROME_BIN || process.env.EDGE_BIN || process.env.BRAVE_BIN

if (!existsSync(join(targetDir, 'manifest.json'))) {
  throw new Error('Build the Chromium target first with npm run build:chromium.')
}
if (!executablePath) {
  console.log('mind-map-e2e: skipped (set CHROME_BIN, EDGE_BIN or BRAVE_BIN to run it)')
  process.exit(0)
}

const manifest = JSON.parse(readFileSync(join(targetDir, 'manifest.json'), 'utf8'))

const context = await chromium.launchPersistentContext('', {
  executablePath,
  headless: process.env.BROWSER_SMOKE_HEADFUL !== '1',
  args: [`--disable-extensions-except=${targetDir}`, `--load-extension=${targetDir}`],
})

const failures = []
try {
  let worker = context.serviceWorkers()[0]
  if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 30_000 })
  const extensionId = new URL(worker.url()).hostname
  if (!extensionId) throw new Error('Could not determine the loaded extension ID.')

  const cases = [
    { name: 'no id', path: 'mindmap.html' },
    { name: 'unknown id', path: 'mindmap.html?id=does-not-exist' },
    { name: 'unknown id with topic', path: 'mindmap.html?id=does-not-exist&topic=root' },
  ]

  for (const testCase of cases) {
    const page = await context.newPage()
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    try {
      await page.goto(`chrome-extension://${extensionId}/${testCase.path}`, {
        waitUntil: 'domcontentloaded',
      })
      await page.waitForFunction(() => (document.querySelector('#root')?.childElementCount ?? 0) > 0, null, {
        timeout: 15_000,
      })
      if (pageErrors.length > 0) failures.push(`${testCase.name}: ${pageErrors.join('; ')}`)
      console.log(`mind-map-e2e: ${testCase.name} rendered (${manifest.version})`)
    } catch (error) {
      failures.push(`${testCase.name}: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      await page.close()
    }
  }
} finally {
  await context.close()
}

if (failures.length > 0) {
  console.error(`mind-map-e2e: ${failures.length} failure(s)`)
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log('mind-map-e2e: all cases passed')
