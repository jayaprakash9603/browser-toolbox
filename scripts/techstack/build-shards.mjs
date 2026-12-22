import fs from 'node:fs'
import path from 'node:path'

import {
  META_KEYS,
  UNSUPPORTED_SIGNALS,
  mapWappCategoryName,
} from './category-map.mjs'
import { buildInventory } from './build-inventory.mjs'
import { stripPatternMetadata, toJsMap, toKeyedMap, toList, toRegexSource } from './normalize-pattern.mjs'
import { CATALOG_DIR, INVENTORY_PATH, SHARDS_DIR, referenceRoot } from './paths.mjs'

function loadReferenceCategories(root) {
  const raw = JSON.parse(fs.readFileSync(path.join(root, 'categories.json'), 'utf8'))
  const byId = new Map()
  for (const [id, entry] of Object.entries(raw)) {
    byId.set(Number(id), entry.name)
  }
  return byId
}

function primaryCategory(tech, catNames) {
  for (const id of tech.cats ?? []) {
    const name = catNames.get(id)
    if (name) return mapWappCategoryName(name)
  }
  return 'misc'
}

function compileList(field) {
  const values = toList(field)
  const patterns = []
  for (const raw of values) {
    if (raw && typeof raw === 'object') {
      for (const key of Object.keys(raw)) {
        const source = toRegexSource(String(key)) ?? String(key)
        if (source) patterns.push(source)
      }
      continue
    }
    const source = toRegexSource(String(raw))
    if (source) patterns.push(source)
  }
  return patterns.length ? patterns : undefined
}

function websiteHostPattern(website) {
  if (typeof website !== 'string') return null
  try {
    const host = new URL(website).hostname.replace(/^www\./, '')
    if (!host.includes('.')) return null
    return host.replace(/\./g, '\\.')
  } catch {
    return null
  }
}

function compileDom(field) {
  return toList(field).map(String).filter(Boolean)
}

function compileImplies(value) {
  if (!value) return undefined
  const names = toList(value)
    .map((item) => stripPatternMetadata(String(item)))
    .filter(Boolean)
  return names.length ? names : undefined
}

function hasSupportedSignals(tech) {
  for (const key of Object.keys(tech)) {
    if (META_KEYS.has(key) || UNSUPPORTED_SIGNALS.has(key)) continue
    if (key === 'implies' || key === 'excludes' || key === 'requires' || key === 'requiresCategory') continue
    return true
  }
  return false
}

function referenceRuleFromTech(name, tech, catNames) {
  if (!hasSupportedSignals(tech)) return null
  const rule = {
    name,
    category: primaryCategory(tech, catNames),
    website: typeof tech.website === 'string' ? tech.website : undefined,
    provenance: 'synthesized',
  }

  const src = compileList(tech.scriptSrc)
  if (src) rule.src = src

  const scriptBodies = compileList(tech.scripts)
  if (scriptBodies) rule.scriptBodies = scriptBodies

  const scriptResponses = compileList(tech.scriptResponses)
  if (scriptResponses) rule.scriptResponses = scriptResponses

  rule.text = compileList(tech.text)
  rule.css = compileList(tech.css)
  rule.html = compileList(tech.html)
  rule.url = compileList(tech.url)
  rule.xhr = compileList(tech.xhr)
  rule.cookies = compileList(tech.cookies)
  rule.comments = compileList(tech.comments)

  const meta = toKeyedMap(tech.meta)
  if (meta) rule.meta = meta
  const headers = toKeyedMap(tech.headers)
  if (headers) rule.headers = headers
  const js = toJsMap(tech.js)
  if (js) rule.js = js

  const dom = compileDom(tech.dom)
  if (dom.length) rule.dom = dom

  const robots = compileList(tech.robots)
  if (robots) rule.robots = robots

  const probe = compileList(tech.probe)
  if (probe) rule.probe = probe

  if (tech.implies) rule.implies = compileImplies(tech.implies)
  if (tech.excludes) rule.excludes = compileImplies(tech.excludes)
  if (tech.requires) rule.requires = compileImplies(tech.requires)

  if (tech.commentPairs) rule.commentPairs = tech.commentPairs

  if (tech.versionResolution) rule.versionResolution = tech.versionResolution

  const signalKeys = [
    'src',
    'scriptBodies',
    'scriptResponses',
    'text',
    'css',
    'html',
    'url',
    'xhr',
    'cookies',
    'inline',
    'comments',
    'meta',
    'headers',
    'js',
    'dom',
    'robots',
    'probe',
    'commentPairs',
    'versionResolution',
  ]
  const hasMatch = signalKeys.some((key) => {
    const value = rule[key]
    if (value == null) return false
    if (Array.isArray(value)) return value.length > 0
    if (typeof value === 'object') return Object.keys(value).length > 0
    return true
  })
  if (!hasMatch) return null

  for (const key of signalKeys) {
    if (rule[key] === undefined) delete rule[key]
  }
  return rule
}

function loadLegacyRules() {
  const legacyPath = path.join(CATALOG_DIR, 'legacy-rules.json')
  if (!fs.existsSync(legacyPath)) return []
  const parsed = JSON.parse(fs.readFileSync(legacyPath, 'utf8'))
  return Array.isArray(parsed) ? parsed : parsed.rules ?? []
}

function shardGroup(category) {
  if (category === 'cms' || category === 'cms-plugin' || category === 'page-builder') return 'cms'
  if (category === 'ecommerce' || category === 'payment') return 'commerce'
  if (
    category === 'js-framework' ||
    category === 'web-framework' ||
    category === 'ui-framework' ||
    category === 'js-library' ||
    category === 'ssg' ||
    category === 'build-tool'
  ) {
    return 'frontend'
  }
  if (category === 'analytics' || category === 'tag-manager' || category === 'marketing' || category === 'ab-testing') {
    return 'analytics'
  }
  if (category === 'advertising') return 'advertising'
  if (category === 'rum' || category === 'error-tracking' || category === 'performance' || category === 'monitoring') {
    return 'monitoring'
  }
  if (category === 'hosting' || category === 'cdn' || category === 'caching' || category === 'web-server') {
    return 'infrastructure'
  }
  if (
    category === 'widget' ||
    category === 'comments' ||
    category === 'video' ||
    category === 'maps' ||
    category === 'font' ||
    category === 'embed'
  ) {
    return 'embeds'
  }
  return 'misc'
}

export function buildShards(root = referenceRoot()) {
  const catNames = loadReferenceCategories(root)
  const techDir = path.join(root, 'technologies')
  const files = fs.readdirSync(techDir).filter((file) => file.endsWith('.json'))
  const byName = new Map()

  for (const legacy of loadLegacyRules()) {
    byName.set(legacy.name, { ...legacy, provenance: 'independent' })
  }

  for (const file of files) {
    const shard = JSON.parse(fs.readFileSync(path.join(techDir, file), 'utf8'))
    for (const [name, tech] of Object.entries(shard)) {
      if (byName.has(name) && byName.get(name).provenance === 'independent') continue
      const rule = referenceRuleFromTech(name, tech, catNames)
      if (rule) {
        byName.set(name, rule)
        continue
      }
      const host = websiteHostPattern(tech.website)
      if (host) {
        byName.set(name, {
          name,
          category: primaryCategory(tech, catNames),
          website: tech.website,
          provenance: 'synthesized',
          src: [host],
        })
      }
    }
  }

  const groups = new Map()
  for (const rule of byName.values()) {
    const group = shardGroup(rule.category)
    const list = groups.get(group) ?? []
    list.push(rule)
    groups.set(group, list)
  }

  for (const list of groups.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name))
  }
  return { groups, rules: [...byName.values()].sort((a, b) => a.name.localeCompare(b.name)) }
}

export function main() {
  fs.mkdirSync(SHARDS_DIR, { recursive: true })
  const inventory = buildInventory()
  const { groups, rules } = buildShards()

  for (const [group, list] of groups.entries()) {
    const outPath = path.join(SHARDS_DIR, `${group}.json`)
    fs.writeFileSync(outPath, `${JSON.stringify({ group, count: list.length, rules: list }, null, 2)}\n`)
    console.log(`shard ${group}: ${list.length}`)
  }

  const authoredNames = new Set(rules.map((rule) => rule.name))
  const rows = inventory.map((row) => {
    if (row.status === 'unsupported') return row
    if (authoredNames.has(row.name)) return { ...row, status: 'authored' }
    return { ...row, status: 'pending' }
  })

  fs.writeFileSync(
    INVENTORY_PATH,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), count: rows.length, rows }, null, 2)}\n`,
  )

  const pending = rows.filter((row) => row.status === 'pending').length
  const authored = rows.filter((row) => row.status === 'authored').length
  const unsupported = rows.filter((row) => row.status === 'unsupported').length
  console.log(`rules: ${rules.length} | inventory authored=${authored} pending=${pending} unsupported=${unsupported}`)
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('build-shards.mjs')) {
  main()
}