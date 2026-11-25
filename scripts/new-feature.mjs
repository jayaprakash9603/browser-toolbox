#!/usr/bin/env node
/**
 * Scaffolds a backend feature module and its extension contribution. Everything it creates
 * starts dormant: the backend module is `enabled: false` and the extension tool stays hidden until
 * the backend advertises the module in its capability manifest.
 *
 *   npm run new-feature -- interview_prep --name "Interview Prep" [--category productivity]
 *     [--prefix ip_] [--api interview-prep] [--backend-only | --extension-only] [--dry-run]
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const FEATURE_ID = /^[a-z][a-z0-9_]{1,39}$/
const TABLE_PREFIX = /^[a-z][a-z0-9]{0,7}_$/
const API_SEGMENT = /^[a-z][a-z0-9-]{0,39}$/
const TEMPLATE_ID = 'example'

function fail(message) {
  console.error(`new-feature: ${message}`)
  process.exit(1)
}

function words(id) {
  return id.split('_').filter(Boolean)
}

function pascal(id) {
  return words(id)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join('')
}

function camel(id) {
  const name = pascal(id)
  return name[0].toLowerCase() + name.slice(1)
}

function titleCase(id) {
  return words(id)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

function defaultPrefix(id) {
  const initials = words(id)
    .map((word) => word[0])
    .join('')
  return `${(initials.length >= 2 ? initials : id.replace(/_/g, '')).slice(0, 8)}_`
}

function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.endsWith('.pyc'))
    .map((entry) => join(entry.parentPath ?? entry.path, entry.name))
    .filter((file) => !file.split(/[\\/]/).includes('__pycache__'))
}

/** Rewrites the reference module into the new one. Order matters: specific patterns first. */
function renamer(names) {
  const replacements = [
    [/name="Example notes"/g, `name="${names.display}"`],
    [/description="Reference module[^"]*"/g, `description="${names.display}. Disabled unless configured."`],
    [/api_prefix="example"/g, `api_prefix="${names.api}"`],
    [/table_prefix="ex_"/g, `table_prefix="${names.prefix}"`],
    [/\/api\/v1\/example\//g, `/api/v1/${names.api}/`],
    [/operation_id="example([A-Z])/g, `operation_id="${names.camel}$1`],
    [/EXAMPLE/g, names.upper],
    [/Example/g, names.pascal],
    [/\bexample\b/g, names.id],
  ]
  return (text) => replacements.reduce((out, [pattern, value]) => out.replace(pattern, value), text)
}

function moduleDocstring(names) {
  return [
    `"""${names.display} module.`,
    '',
    `Dormant until \`modules.${names.id}.enabled\` is true.`,
    'Layers: `domain` (pure rules), `application` (use cases + ports), `adapters` (HTTP, storage).',
    '"""',
    '',
  ].join('\n')
}

function planBackend(root, names) {
  const files = []
  const rename = renamer(names)
  const sources = [
    { dir: 'server/app/modules', docstring: true },
    { dir: 'server/tests/modules', docstring: false },
  ]
  for (const { dir, docstring } of sources) {
    const from = join(root, dir, TEMPLATE_ID)
    const to = join(root, dir, names.id)
    if (!existsSync(from)) fail(`template not found: ${relative(root, from)}`)
    if (existsSync(to)) fail(`already exists: ${relative(root, to)}`)
    for (const file of listFiles(from)) {
      const name = relative(from, file)
      const target = join(to, name.replace(/test_example_module\.py$/, `test_${names.id}_module.py`))
      const contents =
        docstring && name === '__init__.py' ? moduleDocstring(names) : rename(readFileSync(file, 'utf8'))
      files.push({ path: target, contents })
    }
  }
  return files
}

function planSettings(root, names) {
  const path = join(root, 'server/config/settings.yaml')
  if (!existsSync(path)) fail('server/config/settings.yaml not found')
  const text = readFileSync(path, 'utf8')
  const lines = text.split(/\r?\n/)
  if (lines.some((line) => line === `  ${names.id}:`)) return null
  const start = lines.findIndex((line) => line === 'modules:')
  const block = [`  ${names.id}:`, '    enabled: false']
  if (start === -1) return { path, contents: `${text.trimEnd()}\n\nmodules:\n${block.join('\n')}\n` }
  let end = lines.length
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^\S/.test(lines[index])) {
      end = index
      break
    }
  }
  while (end > start + 1 && lines[end - 1].trim() === '') end -= 1
  lines.splice(end, 0, ...block)
  return { path, contents: `${lines.join('\n').trimEnd()}\n` }
}

function planExtension(root, names, category) {
  const categories = readFileSync(join(root, 'src/core/registry/categories.ts'), 'utf8')
  if (!categories.includes(`id: '${category}'`)) fail(`unknown category: ${category}`)
  const dir = join(root, 'src/features', names.id)
  if (existsSync(dir)) fail(`already exists: ${relative(root, dir)}`)
  const toolId = `${category}.${names.slug}`
  const contribution = `import { PuzzleIcon } from 'lucide-react'

import { defineFeature } from '@/core/features/contribution'
import { defineTool } from '@/core/registry'

export default defineFeature({
  id: '${names.id}',
  version: '1',
  requires: { backend: true, auth: 'authenticated', featureFlag: '${names.id}' },
  tools:
    import.meta.env.VITE_FEATURE_${names.upper} === 'false'
      ? []
      : [
          defineTool({
            id: '${toolId}',
            name: '${names.display}',
            description: '${names.display}, powered by your connected backend.',
            category: '${category}',
            icon: PuzzleIcon,
            keywords: [${words(names.id)
              .map((word) => `'${word}'`)
              .join(', ')}],
            route: '/tools/${category}/${names.slug}',
            capabilities: ['SIDE_PANEL'],
            status: 'experimental',
            loader: () => import('./Tool'),
          }),
        ],
})
`
  const tool = `import './i18n'
import { useTranslation } from 'react-i18next'

import { toolRegistry } from '@/core/registry'
import { ToolPage } from '@/shared/components/ToolPage'

const TOOL_ID = '${toolId}'

export default function ${names.pascal}Tool() {
  const { t } = useTranslation()
  const tool = toolRegistry.getRegistered(TOOL_ID)
  if (!tool) return null

  return (
    <ToolPage tool={tool}>
      <p className="text-sm text-muted-foreground">{t('${names.id}.empty')}</p>
    </ToolPage>
  )
}
`
  const i18n = `import { registerToolLocale } from '@/i18n/registerToolLocale'

registerToolLocale({
  '${names.id}.empty': 'Nothing here yet.',
})
`
  return [
    { path: join(dir, 'contribution.ts'), contents: contribution },
    { path: join(dir, 'Tool.tsx'), contents: tool },
    { path: join(dir, 'i18n.ts'), contents: i18n },
  ]
}

/** Long module ids can push renamed lines past ruff's limit; the server's own ruff fixes that. */
function formatBackend(root, files, skip) {
  const server = join(root, 'server')
  const python = files.map((file) => relative(server, file.path)).filter((path) => path.endsWith('.py'))
  if (skip || python.length === 0) return
  if (!existsSync(join(server, '.venv'))) {
    console.log('note: run `uv run ruff format .` in server/ once its environment exists')
    return
  }
  const result = spawnSync('uv', ['run', 'ruff', 'format', ...python], { cwd: server, stdio: 'ignore' })
  if (result.status !== 0) console.log('note: ruff format failed; run `uv run ruff format .` in server/')
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      category: { type: 'string', default: 'productivity' },
      prefix: { type: 'string' },
      api: { type: 'string' },
      'backend-only': { type: 'boolean', default: false },
      'extension-only': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      'no-format': { type: 'boolean', default: false },
      root: { type: 'string' },
    },
  })
  const [id] = positionals
  if (!id || positionals.length > 1) fail('usage: npm run new-feature -- <feature_id> [--name "Name"]')
  if (!FEATURE_ID.test(id)) fail(`feature id must be snake_case (2-40 chars): ${id}`)
  if (id === TEMPLATE_ID) fail('choose a different id; "example" is the template')
  if (values['backend-only'] && values['extension-only']) fail('pick at most one of --backend-only / --extension-only')

  const root = resolve(values.root ?? DEFAULT_ROOT)
  const names = {
    id,
    slug: id.replace(/_/g, '-'),
    upper: id.toUpperCase(),
    pascal: pascal(id),
    camel: camel(id),
    display: values.name ?? titleCase(id),
    prefix: values.prefix ?? defaultPrefix(id),
    api: values.api ?? id.replace(/_/g, '-'),
  }
  if (!TABLE_PREFIX.test(names.prefix)) fail(`table prefix must look like "ja_": ${names.prefix}`)
  if (!API_SEGMENT.test(names.api)) fail(`api segment must be a lowercase path segment: ${names.api}`)
  if (/["'\\`$]/.test(names.display)) fail('display name cannot contain quotes, backslashes or $')
  if (names.display.length > 60) fail('display name must be at most 60 characters')

  const files = []
  if (!values['extension-only']) {
    files.push(...planBackend(root, names))
    const settings = planSettings(root, names)
    if (settings) files.push(settings)
  }
  if (!values['backend-only']) files.push(...planExtension(root, names, values.category))

  for (const file of files) {
    const label = relative(root, file.path).split('\\').join('/')
    if (values['dry-run']) {
      console.log(`would write ${label}`)
      continue
    }
    mkdirSync(dirname(file.path), { recursive: true })
    writeFileSync(file.path, file.contents)
    console.log(`wrote ${label}`)
  }

  if (!values['dry-run']) formatBackend(root, files, values['no-format'])

  if (!values['dry-run']) {
    console.log(`
${names.display} is scaffolded and dormant.
  Backend:   set modules.${id}.enabled: true (or BT__MODULES__${names.upper}__ENABLED=true)
  Extension: the tool appears only when the backend advertises "${id}" as enabled
  Remove:    VITE_FEATURE_${names.upper}=false drops it from an extension build`)
  }
}

main()
