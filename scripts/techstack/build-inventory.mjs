import fs from 'node:fs'
import path from 'node:path'

import {
  META_KEYS,
  SIGNAL_KINDS,
  UNSUPPORTED_SIGNALS,
  mapWappCategoryName,
} from './category-map.mjs'
import { CATALOG_DIR, INVENTORY_PATH, referenceRoot } from './paths.mjs'

function loadReferenceCategories(root) {
  const raw = JSON.parse(fs.readFileSync(path.join(root, 'categories.json'), 'utf8'))
  const byId = new Map()
  for (const [id, entry] of Object.entries(raw)) {
    byId.set(Number(id), entry.name)
  }
  return byId
}

function signalKindsFor(tech) {
  const kinds = []
  for (const key of Object.keys(tech)) {
    if (META_KEYS.has(key) || key === 'implies' || key === 'excludes' || key === 'requires' || key === 'requiresCategory') {
      continue
    }
    if (SIGNAL_KINDS.includes(key) || UNSUPPORTED_SIGNALS.has(key)) kinds.push(key)
  }
  return kinds.sort()
}

function isUnsupportedOnly(kinds) {
  const supported = kinds.filter((k) => !UNSUPPORTED_SIGNALS.has(k))
  return supported.length === 0 && kinds.length > 0
}

function primaryCategory(tech, catNames) {
  for (const id of tech.cats ?? []) {
    const name = catNames.get(id)
    if (name) return mapWappCategoryName(name)
  }
  return 'misc'
}

function wappCategoryLabels(tech, catNames) {
  return (tech.cats ?? []).map((id) => catNames.get(id)).filter(Boolean)
}

export function buildInventory(root = referenceRoot()) {
  const catNames = loadReferenceCategories(root)
  const techDir = path.join(root, 'technologies')
  const files = fs.readdirSync(techDir).filter((file) => file.endsWith('.json'))
  const rows = []

  for (const file of files) {
    const shard = JSON.parse(fs.readFileSync(path.join(techDir, file), 'utf8'))
    for (const [name, tech] of Object.entries(shard)) {
      const signalKinds = signalKindsFor(tech)
      const unsupportedOnly = isUnsupportedOnly(signalKinds)
      rows.push({
        name,
        category: primaryCategory(tech, catNames),
        wappCategories: wappCategoryLabels(tech, catNames),
        signalKinds,
        status: unsupportedOnly ? 'unsupported' : 'pending',
        unsupportedReason: unsupportedOnly ? 'dns_or_cert_signals_only' : undefined,
      })
    }
  }

  rows.sort((a, b) => a.name.localeCompare(b.name))
  return rows
}

export function main() {
  fs.mkdirSync(CATALOG_DIR, { recursive: true })
  const rows = buildInventory()
  fs.writeFileSync(INVENTORY_PATH, `${JSON.stringify({ generatedAt: new Date().toISOString(), count: rows.length, rows }, null, 2)}\n`)
  const unsupported = rows.filter((row) => row.status === 'unsupported').length
  console.log(`inventory: ${rows.length} rows (${unsupported} unsupported-only)`)
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('build-inventory.mjs')) {
  main()
}