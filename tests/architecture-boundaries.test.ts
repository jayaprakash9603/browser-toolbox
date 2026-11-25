import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..')
const SRC = join(ROOT, 'src')

interface ImportRef {
  file: string
  specifier: string
  target: string
}

const IMPORT_PATTERN =
  /(?:^|[^\w$.])(?:import|export)\s+(?:type\s+)?(?:[\w$*{}\s,]+\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g

function toPosix(path: string): string {
  return path.split('\\').join('/')
}

/** Resolves `@/` and relative specifiers to repo paths like `src/core/registry/types`. */
function resolveSpecifier(file: string, specifier: string): string {
  if (specifier.startsWith('@/')) return `src/${specifier.slice(2)}`
  if (specifier.startsWith('.')) return posix.normalize(posix.join(posix.dirname(file), specifier))
  return specifier
}

function parseImports(file: string, source: string): ImportRef[] {
  const refs: ImportRef[] = []
  for (const match of source.matchAll(IMPORT_PATTERN)) {
    const specifier = match[1] ?? match[2]
    if (specifier) refs.push({ file, specifier, target: resolveSpecifier(file, specifier) })
  }
  return refs
}

function sourceFiles(): string[] {
  return readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((entry) => /\.(ts|tsx)$/.test(entry) && !entry.endsWith('.d.ts'))
    .map((entry) => toPosix(join('src', entry)))
}

const FILES = sourceFiles()
const IMPORTS = FILES.flatMap((file) => parseImports(file, readFileSync(join(ROOT, file), 'utf8')))

function within(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}.`)
}

function importsFrom(prefixes: string[]): ImportRef[] {
  return IMPORTS.filter((ref) => prefixes.some((prefix) => within(ref.file, prefix)))
}

function describeRefs(refs: ImportRef[]): string[] {
  return refs.map((ref) => `${ref.file} -> ${ref.specifier}`)
}

/**
 * Core imports from upper layers that predate the backend work. The list may only shrink: a
 * stale entry fails the test so it gets removed.
 */
const LEGACY_CORE_IMPORTS = new Set([
  'src/core/bookmarks/classify.ts -> @/tools/productivity/bookmarks/service',
  'src/core/bookmarks/duplicates.ts -> @/tools/productivity/bookmarks/service',
  'src/core/bookmarks/importExport.ts -> @/tools/productivity/bookmarks/service',
  'src/core/bookmarks/organize.ts -> @/tools/productivity/bookmarks/service',
  'src/core/bookmarks/query.ts -> @/tools/productivity/bookmarks/service',
  'src/core/clipboard/clipboardService.ts -> @/features/settings/settingsService',
  'src/core/reactDevtools/theme.ts -> @/features/settings/settingsService',
  'src/core/registry/defineTool.ts -> @/features/search/allToolSearchEntries',
  'src/core/registry/toolRegistry.ts -> @/features/search/scoreMatch',
])

const UPPER_LAYERS = ['src/features', 'src/tools', 'src/app', 'src/modules']

/** Platform code that must run in the service worker and in tests without React. */
const FRAMEWORK_FREE = ['src/core/backend', 'src/core/features', 'src/core/registry/availability.ts']
const UI_PACKAGES = ['react', 'react-dom', 'lucide-react', 'motion', 'src/shared/components']

/** Generic backend plumbing: it must not know which features exist. */
const GENERIC_BACKEND = [
  'src/core/backend',
  'src/core/features',
  'src/features/backend',
  'src/features/backend-sync',
  'src/features/feature-host',
  'src/features/ai-chat',
]

/** Folders that ship a `contribution.ts` are backend features and must be removable as a unit. */
function featureFolders(): string[] {
  return FILES.filter((file) => /^src\/(features\/[^/]+|tools\/[^/]+\/[^/]+)\/contribution\.ts$/.test(file)).map(
    (file) => posix.dirname(file),
  )
}

const CONTENT_SCRIPTS = ['src/chrome/content']

describe('import scanner', () => {
  it('finds static, type, side-effect, re-export and dynamic imports', () => {
    const refs = parseImports(
      'src/core/x/a.ts',
      [
        "import { a } from '@/features/one'",
        "import type { B } from '../registry/types'",
        "import './side-effect'",
        "export { c } from '@/tools/two/three'",
        "const lazy = () => import('@/modules')",
        "export * from 'react'",
      ].join('\n'),
    )
    expect(refs.map((ref) => ref.target)).toEqual([
      'src/features/one',
      'src/core/registry/types',
      'src/core/x/side-effect',
      'src/tools/two/three',
      'src/modules',
      'react',
    ])
  })

  it('scans the real source tree', () => {
    expect(FILES.length).toBeGreaterThan(500)
    expect(IMPORTS.length).toBeGreaterThan(FILES.length)
    expect(FILES).toContain('src/core/registry/availability.ts')
  })
})

describe('architecture boundaries', () => {
  it('keeps core below features, tools, app and modules (legacy imports frozen)', () => {
    const offending = describeRefs(
      importsFrom(['src/core']).filter((ref) => UPPER_LAYERS.some((layer) => within(ref.target, layer))),
    )
    expect(offending.filter((entry) => !LEGACY_CORE_IMPORTS.has(entry))).toEqual([])
    expect([...LEGACY_CORE_IMPORTS].filter((entry) => !offending.includes(entry))).toEqual([])
  })

  it('keeps availability, contributions and backend transport framework-free', () => {
    const offending = importsFrom(FRAMEWORK_FREE).filter((ref) =>
      UI_PACKAGES.some((pkg) => within(ref.target, pkg)),
    )
    expect(describeRefs(offending)).toEqual([])
  })

  it('keeps generic backend plumbing unaware of concrete tools and features', () => {
    const offending = importsFrom(GENERIC_BACKEND).filter(
      (ref) =>
        within(ref.target, 'src/tools') ||
        (within(ref.target, 'src/modules') && ref.target !== 'src/modules/contributions'),
    )
    expect(describeRefs(offending)).toEqual([])
  })

  it('lets nothing outside a backend feature folder import its internals', () => {
    const folders = featureFolders()
    const offending = IMPORTS.filter((ref) =>
      folders.some((folder) => within(ref.target, folder) && !within(ref.file, folder)),
    )
    expect(describeRefs(offending)).toEqual([])
  })

  it('never lets page content scripts reach backend credentials', () => {
    const offending = importsFrom(CONTENT_SCRIPTS).filter(
      (ref) => within(ref.target, 'src/core/backend') && !ref.target.endsWith('/protocol'),
    )
    expect(describeRefs(offending)).toEqual([])
  })

  it('discovers contributions only through the modules composition root', () => {
    const discovery = FILES.filter((file) =>
      readFileSync(join(ROOT, file), 'utf8').includes("'/src/tools/*/*/contribution.ts'"),
    )
    expect(discovery).toEqual(['src/modules/contributions.ts'])
    expect(dirname(discovery[0])).toBe('src/modules')
  })
})
