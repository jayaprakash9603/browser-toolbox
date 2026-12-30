/**
 * Refresh vendor/mind-elixir from the Mind Elixir Core upstream repo (trimmed snapshot).
 * Copies LICENSE, package.json (imported by the core for its version), and src/ minus dev-only files.
 * Never touches src/mindmap-host (One Panel overlay).
 *
 * Usage: node scripts/sync-mind-elixir.mjs --ref <tag-or-commit>
 * Default ref is the verified commit recorded in docs/mind-map/decisions.md.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'

import { listFiles, overlayRoot, TRIMMED_SRC, UPSTREAM_REPO, vendorRoot, vendorSrcRoot, writeVendorLock } from './mind-elixir-core.mjs'

const DEFAULT_REF = 'afdc78618b881646aaaa6cb254780db0dff4fc0e'

function parseArgs(argv) {
  let ref = DEFAULT_REF
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--ref') ref = argv[++i] ?? ref
  }
  return { ref }
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', shell: false })
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim()
    throw new Error(`${command} ${args.join(' ')} failed${detail ? `:\n${detail}` : ''}`)
  }
  return (result.stdout || '').trim()
}

const { ref } = parseArgs(process.argv.slice(2))
const staging = mkdtempSync(join(tmpdir(), 'mind-elixir-sync-'))
const cloneDir = join(staging, 'repo')
// autocrlf=false keeps upstream bytes exactly as stored, so the vendored copy matches the upstream commit.
const gitConfig = ['-c', 'core.autocrlf=false']

try {
  console.log(`[mindelixir:sync] clone ${UPSTREAM_REPO} (${ref})`)
  if (/^[0-9a-f]{7,40}$/i.test(ref)) {
    run('git', [...gitConfig, 'clone', UPSTREAM_REPO, cloneDir], staging)
    run('git', [...gitConfig, 'checkout', ref], cloneDir)
  } else {
    run('git', [...gitConfig, 'clone', '--depth', '1', '--branch', ref, UPSTREAM_REPO, cloneDir], staging)
  }
  const commit = run('git', ['rev-parse', 'HEAD'], cloneDir)
  console.log(`[mindelixir:sync] ${ref} @ ${commit}`)

  rmSync(vendorRoot, { recursive: true, force: true })
  mkdirSync(vendorRoot, { recursive: true })
  cpSync(join(cloneDir, 'LICENSE'), join(vendorRoot, 'LICENSE'))
  cpSync(join(cloneDir, 'package.json'), join(vendorRoot, 'package.json'))

  const srcDir = join(cloneDir, 'src')
  cpSync(srcDir, vendorSrcRoot, {
    recursive: true,
    filter: (source) => {
      const rel = relative(srcDir, source).split(sep).join('/')
      return !rel || !TRIMMED_SRC.test(rel)
    },
  })

  const meta = { repo: UPSTREAM_REPO, ref, commit, syncedAt: new Date().toISOString() }
  writeFileSync(
    join(vendorRoot, 'SOURCE.txt'),
    [
      'FROZEN UPSTREAM SNAPSHOT. Do not edit anything in this directory.',
      'Map behavior lives in src/mindmap-host (overlay), never here or in the Mind Elixir git repo.',
      'Refresh only with: npm run mindelixir:sync -- --ref <git-ref>',
      'Trimmed: dev*.ts, dev*.css, branchTests.ts, docs.ts, exampleData/ (dev-only; see docs/mind-map/decisions.md).',
      JSON.stringify(meta, null, 2),
      '',
    ].join('\n'),
  )
  const lock = writeVendorLock(meta)
  console.log(`[mindelixir:sync] srcHash ${lock.srcHash}`)
  console.log(`[mindelixir:sync] wrote vendor/mind-elixir (${listFiles(vendorRoot).length} files)`)

  const overlays = listFiles(overlayRoot)
  if (overlays.length) {
    console.log('[mindelixir:sync] overlay files still in place (re-check after large upstream changes):')
    for (const file of overlays) console.log(`  - ${file}`)
  } else {
    console.log('[mindelixir:sync] no overlay files yet (src/mindmap-host)')
  }
} finally {
  rmSync(staging, { recursive: true, force: true })
}
