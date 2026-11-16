/**
 * Snapshot client-only Excaliself drawing helpers into vendor/excaliself.
 * Does not copy MCP, auth, collab, Docker, or the landing site.
 *
 * Usage: node scripts/sync-excaliself.mjs [--ref main]
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const vendorRoot = join(root, 'vendor', 'excaliself')
const repoUrl = 'https://github.com/maciekzygmunt/excaliself.git'

const COPY_PATHS = [
  'LICENSE',
  'src/components/excalidraw-portal.tsx',
  'src/hooks/use-debounce-callback.ts',
  'src/features/drawings/search.ts',
  'src/features/drawings/export-file.ts',
  'src/components/drawing-gallery/preview.ts',
]

function parseArgs(argv) {
  let ref = 'main'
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

function patchSearch(source) {
  return source
    .replace(/\r\n/g, '\n')
    .replace(
      'import type { Drawing } from "./queries"\n\n',
      `export type DrawingSearchFields = {\n  name: string\n  searchText: string\n}\n\n`,
    )
    .replaceAll('Pick<Drawing, "searchText">', 'Pick<DrawingSearchFields, "searchText">')
    .replaceAll('Pick<Drawing, "name" | "searchText">', 'DrawingSearchFields')
}

function patchExportFile(source) {
  return `// Snapshot only — One Panel imports src/tools/design/draw/exportFile.ts instead.\n${source}`
}

const { ref } = parseArgs(process.argv.slice(2))
const staging = mkdtempSync(join(tmpdir(), 'excaliself-sync-'))
const cloneDir = join(staging, 'repo')

try {
  console.log(`[excaliself:sync] clone ${repoUrl} (${ref})`)
  run('git', ['clone', '--depth', '1', '--branch', ref, repoUrl, cloneDir], staging)
  const commit = run('git', ['rev-parse', 'HEAD'], cloneDir)
  console.log(`[excaliself:sync] ${ref} @ ${commit}`)

  rmSync(vendorRoot, { recursive: true, force: true })
  mkdirSync(vendorRoot, { recursive: true })

  for (const rel of COPY_PATHS) {
    const from = join(cloneDir, rel)
    if (!existsSync(from)) throw new Error(`Upstream missing ${rel}`)
    const to = join(vendorRoot, rel)
    mkdirSync(dirname(to), { recursive: true })
    let source = readFileSync(from, 'utf8').replace(/\r\n/g, '\n')
    if (rel.endsWith('search.ts')) source = patchSearch(source)
    if (rel.endsWith('export-file.ts')) source = patchExportFile(source)
    writeFileSync(to, source)
    console.log(`[excaliself:sync] copied ${rel}`)
  }

  const lock = {
    repo: repoUrl,
    ref,
    commit,
    syncedAt: new Date().toISOString(),
    files: COPY_PATHS,
  }
  writeFileSync(join(vendorRoot, 'excaliself.lock.json'), `${JSON.stringify(lock, null, 2)}\n`)
  writeFileSync(
    join(vendorRoot, 'SOURCE.txt'),
    [
      'TRIMMED CLIENT SNAPSHOT. Do not copy MCP, auth, collab, or server code from upstream.',
      'One Panel Draw lives in src/tools/design/draw and src/core/draw.',
      'Refresh only with: npm run excaliself:sync -- --ref <git-ref>',
      JSON.stringify(lock, null, 2),
      '',
    ].join('\n'),
  )
  console.log(`[excaliself:sync] wrote ${relative(root, vendorRoot)} (${COPY_PATHS.length} files)`)
} finally {
  rmSync(staging, { recursive: true, force: true })
}
