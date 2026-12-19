/**
 * Refresh vendor/letxpath from the LetXPath upstream repo (full tree, copied verbatim).
 * Never touches src/letxpath-host (One Panel overlay).
 *
 * Usage: node scripts/sync-letxpath.mjs [--ref master]
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { listFiles, overlayRoot, UPSTREAM_REPO, vendorRoot, writeVendorLock } from './letxpath-core.mjs'

// The upstream .gitignore would hide vendored files (.github, .vscode) from this repo and break fresh-clone freeze checks.
const EXCLUDED_TOP_LEVEL = new Set(['.git', 'node_modules', '.gitignore'])

function parseArgs(argv) {
  let ref = 'master'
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
const staging = mkdtempSync(join(tmpdir(), 'letxpath-sync-'))
const cloneDir = join(staging, 'repo')
// autocrlf=false keeps upstream bytes exactly as stored, so the vendored copy matches the upstream commit.
const gitConfig = ['-c', 'core.autocrlf=false']

try {
  console.log(`[letxpath:sync] clone ${UPSTREAM_REPO} (${ref})`)
  if (/^[0-9a-f]{7,40}$/i.test(ref)) {
    run('git', [...gitConfig, 'clone', UPSTREAM_REPO, cloneDir], staging)
    run('git', [...gitConfig, 'checkout', ref], cloneDir)
  } else {
    run('git', [...gitConfig, 'clone', '--depth', '1', '--branch', ref, UPSTREAM_REPO, cloneDir], staging)
  }
  const commit = run('git', ['rev-parse', 'HEAD'], cloneDir)
  console.log(`[letxpath:sync] ${ref} @ ${commit}`)

  rmSync(vendorRoot, { recursive: true, force: true })
  mkdirSync(vendorRoot, { recursive: true })
  cpSync(cloneDir, vendorRoot, {
    recursive: true,
    filter: (source) => {
      const rel = relative(cloneDir, source)
      return !rel || !EXCLUDED_TOP_LEVEL.has(rel.split(sep)[0])
    },
  })

  const meta = { repo: UPSTREAM_REPO, ref, commit, syncedAt: new Date().toISOString() }
  writeFileSync(
    join(vendorRoot, 'SOURCE.txt'),
    [
      'FROZEN UPSTREAM SNAPSHOT. Do not edit anything in this directory.',
      'Studio behavior lives in src/letxpath-host (overlay), never here or in the LetXPath git repo.',
      'Refresh only with: npm run letxpath:sync -- --ref <git-ref>',
      'Not copied: .git, node_modules, and the upstream .gitignore (it would hide vendored files in this repo).',
      JSON.stringify(meta, null, 2),
      '',
    ].join('\n'),
  )
  const lock = writeVendorLock(meta)
  console.log(`[letxpath:sync] srcHash ${lock.srcHash}`)
  console.log(`[letxpath:sync] wrote vendor/letxpath (${listFiles(vendorRoot).length} files)`)

  const overlays = listFiles(overlayRoot)
  if (overlays.length) {
    console.log('[letxpath:sync] overlay files still in place (re-check after large upstream changes):')
    for (const file of overlays) console.log(`  - ${file}`)
  } else {
    console.log('[letxpath:sync] no overlay files yet (src/letxpath-host)')
  }
} finally {
  rmSync(staging, { recursive: true, force: true })
}
