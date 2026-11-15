/**
 * Refresh vendor/mobile-simulator from a branch of the mobile-simulator git repo.
 * Never touches src/simulator-host (One Panel overlay).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import {
  framesDest,
  listFiles,
  overlayRoot,
  root,
  vendorRoot,
  vendorSrc,
  writeVendorLock,
} from './msim-core.mjs'

function parseArgs(argv) {
  let branch = 'origin/in-page-full-simulator'
  let repo = resolve('D:\\Projects\\mobile-simulator')
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--branch') branch = argv[++i] ?? branch
    else if (arg === '--repo') repo = resolve(argv[++i] ?? repo)
  }
  return { branch, repo }
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', shell: false })
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim()
    throw new Error(`${command} ${args.join(' ')} failed${detail ? `:\n${detail}` : ''}`)
  }
  return (result.stdout || '').trim()
}

function copyDir(from, to) {
  mkdirSync(to, { recursive: true })
  if (process.platform === 'win32') {
    const result = spawnSync(
      'robocopy',
      [from, to, '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/nc', '/ns', '/np'],
      { encoding: 'utf8' },
    )
    const code = result.status ?? 1
    if (code >= 8) {
      throw new Error(`robocopy failed (${code}): ${result.stderr || result.stdout}`)
    }
    return
  }
  run('cp', ['-R', `${from}/.`, to], root)
}

const { branch, repo } = parseArgs(process.argv.slice(2))
if (!existsSync(join(repo, '.git'))) {
  throw new Error(`Not a git repo: ${repo}`)
}

console.log(`[msim:sync] fetch ${repo}`)
run('git', ['fetch', '--all', '--tags'], repo)
const commit = run('git', ['rev-parse', branch], repo)
console.log(`[msim:sync] ${branch} @ ${commit}`)

const staging = mkdtempSync(join(tmpdir(), 'msim-sync-'))
const zipPath = join(staging, 'msim.zip')
const extractDir = join(staging, 'tree')
mkdirSync(extractDir)

try {
  run('git', ['archive', '--format=zip', '-o', zipPath, branch, 'src', 'public/frames'], repo)
  run('tar', ['-xf', zipPath, '-C', extractDir], staging)

  const extractedSrc = join(extractDir, 'src')
  const extractedFrames = join(extractDir, 'public', 'frames')
  if (!existsSync(extractedSrc)) throw new Error('Archive did not contain src/')

  rmSync(vendorSrc, { recursive: true, force: true })
  mkdirSync(vendorRoot, { recursive: true })
  copyDir(extractedSrc, vendorSrc)

  if (existsSync(extractedFrames)) {
    rmSync(framesDest, { recursive: true, force: true })
    copyDir(extractedFrames, framesDest)
  }

  const lock = writeVendorLock({
    repo,
    branch,
    commit,
    syncedAt: new Date().toISOString(),
  })
  console.log(`[msim:sync] srcHash ${lock.srcHash}`)
  console.log(`[msim:sync] framesHash ${lock.framesHash}`)

  console.log(`[msim:sync] wrote vendor/mobile-simulator/src (${listFiles(vendorSrc).length} files)`)
  if (existsSync(framesDest)) {
    console.log(`[msim:sync] wrote public/frames (${listFiles(framesDest).length} files)`)
  }

  const overlays = listFiles(overlayRoot)
  if (overlays.length) {
    console.log('[msim:sync] overlay files still in place (re-check after large upstream changes):')
    for (const file of overlays) console.log(`  - ${file}`)
  } else {
    console.log('[msim:sync] no overlay files yet (src/simulator-host/overrides)')
  }
} finally {
  rmSync(staging, { recursive: true, force: true })
}
