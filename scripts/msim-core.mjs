/**
 * Frozen mobile-simulator core: hash vendor src + synced frames so hand-edits fail the build.
 * One Panel behavior lives in src/simulator-host, never in vendor/ or the upstream repo.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const vendorRoot = join(root, 'vendor', 'mobile-simulator')
export const vendorSrc = join(vendorRoot, 'src')
export const overlayRoot = join(root, 'src', 'simulator-host', 'overrides')
export const framesDest = join(root, 'public', 'frames')
export const lockPath = join(root, 'vendor', 'mobile-simulator.lock.json')
export const sourceTxtPath = join(vendorRoot, 'SOURCE.txt')

export function listFiles(dir, prefix = '') {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) out.push(...listFiles(join(dir, entry.name), rel))
    else out.push(rel.replace(/\\/g, '/'))
  }
  return out
}

export function hashDir(dir) {
  const files = listFiles(dir).sort()
  const h = createHash('sha256')
  for (const rel of files) {
    h.update(rel)
    h.update('\0')
    h.update(readFileSync(join(dir, rel)))
    h.update('\0')
  }
  return h.digest('hex')
}

export function vendorSrcHash() {
  return hashDir(vendorSrc)
}

export function framesHash() {
  return existsSync(framesDest) ? hashDir(framesDest) : ''
}

export function readLock() {
  return JSON.parse(readFileSync(lockPath, 'utf8'))
}

export function writeVendorLock(lock) {
  const payload = {
    ...lock,
    srcHash: vendorSrcHash(),
    framesHash: framesHash(),
  }
  writeFileSync(lockPath, `${JSON.stringify(payload, null, 2)}\n`)
  writeFileSync(
    sourceTxtPath,
    [
      'FROZEN CORE. Do not edit anything in this directory.',
      'One Panel changes belong in src/simulator-host (overlay), never here and never in the mobile-simulator git repo.',
      'Refresh only with: npm run msim:sync -- --branch <ref>',
      JSON.stringify(payload, null, 2),
      '',
    ].join('\n'),
  )
  return payload
}

export function assertVendorFrozen() {
  if (!existsSync(vendorSrc)) {
    throw new Error('vendor/mobile-simulator/src is missing. Restore it with npm run msim:sync.')
  }
  if (!existsSync(lockPath)) {
    throw new Error('vendor/mobile-simulator.lock.json is missing. Restore it with npm run msim:sync.')
  }
  const lock = readLock()
  const src = vendorSrcHash()
  const frames = framesHash()
  const problems = []
  if (lock.srcHash !== src) {
    problems.push(`vendor/mobile-simulator/src sha256 ${src} does not match lock ${lock.srcHash ?? '(missing)'}`)
  }
  if ((lock.framesHash ?? '') !== frames) {
    problems.push(`public/frames sha256 ${frames} does not match lock ${lock.framesHash ?? '(missing)'}`)
  }
  if (problems.length) {
    throw new Error(
      [
        'Mobile-simulator core is frozen. Do not edit vendor/mobile-simulator, public/frames, or the mobile-simulator git repo.',
        'Revert those files and implement the behavior in src/simulator-host (overrides / in-page host) or src/chrome/background/responsiveViewer.',
        ...problems,
      ].join('\n'),
    )
  }
}
