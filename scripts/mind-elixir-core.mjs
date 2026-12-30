/**
 * Frozen Mind Elixir core: hash vendor/mind-elixir so hand-edits fail the build.
 * Map behavior lives in src/mindmap-host (overlay), never in vendor/ or the upstream repo.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const UPSTREAM_REPO = 'https://github.com/SSShooter/mind-elixir-core.git'
export const vendorRoot = join(root, 'vendor', 'mind-elixir')
export const vendorSrcRoot = join(vendorRoot, 'src')
export const lockPath = join(root, 'vendor', 'mind-elixir.lock.json')
export const sourceTxtPath = join(vendorRoot, 'SOURCE.txt')
export const overlayRoot = join(root, 'src', 'mindmap-host')

/**
 * Upstream files that are dev-only or depend on dev-only packages (katex, marked, example data).
 * The runtime core never imports them (verified in docs/mind-map/decisions.md).
 */
export const TRIMMED_SRC = /^(dev[^/]*\.(ts|css)|branchTests\.ts|docs\.ts|exampleData)(\/|$)/

// Text files ignore CRLF vs LF so the lock matches on every machine.
const BINARY_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.pdf', '.zip'])

export function listFiles(dir, prefix = '') {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) out.push(...listFiles(join(dir, entry.name), rel))
    else out.push(rel)
  }
  return out
}

/** Every file in the snapshot except SOURCE.txt, which the sync writes as a human-readable receipt. */
function vendorFiles() {
  return listFiles(vendorRoot)
    .filter((rel) => rel !== 'SOURCE.txt')
    .sort()
}

function normalizedBytes(rel) {
  const raw = readFileSync(join(vendorRoot, rel))
  if (BINARY_EXTENSIONS.has(extname(rel).toLowerCase())) return raw
  return Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
}

export function vendorSrcHash() {
  const hash = createHash('sha256')
  for (const rel of vendorFiles()) {
    hash.update(rel)
    hash.update('\0')
    hash.update(normalizedBytes(rel))
    hash.update('\0')
  }
  return hash.digest('hex')
}

export function readLock() {
  return JSON.parse(readFileSync(lockPath, 'utf8'))
}

export function writeVendorLock(meta) {
  const payload = { ...meta, srcHash: vendorSrcHash() }
  writeFileSync(lockPath, `${JSON.stringify(payload, null, 2)}\n`)
  return payload
}

export function assertVendorFrozen() {
  if (!existsSync(vendorRoot)) {
    throw new Error('vendor/mind-elixir is missing. Restore it with npm run mindelixir:sync.')
  }
  if (!existsSync(join(vendorRoot, 'LICENSE'))) {
    throw new Error('vendor/mind-elixir/LICENSE is missing. Keep the upstream license with the vendored code.')
  }
  if (!existsSync(lockPath)) {
    throw new Error('vendor/mind-elixir.lock.json is missing. Restore it with npm run mindelixir:sync.')
  }
  const leaked = listFiles(vendorSrcRoot).filter((rel) => TRIMMED_SRC.test(rel))
  if (leaked.length > 0) {
    throw new Error(`dev-only upstream files must not be vendored: ${leaked.join(', ')}. Re-run mindelixir:sync.`)
  }
  const lock = readLock()
  const hash = vendorSrcHash()
  if (lock.srcHash !== hash) {
    throw new Error(
      [
        'Mind Elixir vendor is frozen. Do not edit vendor/mind-elixir, vendor/mind-elixir.lock.json, or the Mind Elixir upstream checkout.',
        'Revert those files and implement the behavior in src/mindmap-host (overrides or host modules).',
        `vendor/mind-elixir sha256 ${hash} does not match lock ${lock.srcHash ?? '(missing)'}`,
      ].join('\n'),
    )
  }
}
