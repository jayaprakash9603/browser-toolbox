import fs from 'node:fs'

import { INVENTORY_PATH, SHARDS_DIR } from './paths.mjs'

function loadRules() {
  const rules = []
  for (const file of fs.readdirSync(SHARDS_DIR)) {
    if (!file.endsWith('.json')) continue
    const shard = JSON.parse(fs.readFileSync(`${SHARDS_DIR}/${file}`, 'utf8'))
    rules.push(...(shard.rules ?? []))
  }
  return rules
}

export function main() {
  const inventory = JSON.parse(fs.readFileSync(INVENTORY_PATH, 'utf8'))
  const rules = loadRules()
  const ruleNames = new Set(rules.map((rule) => rule.name))
  const byStatus = { authored: 0, pending: 0, unsupported: 0 }
  const byCategory = new Map()

  for (const row of inventory.rows) {
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1
    const cat = row.category
    const bucket = byCategory.get(cat) ?? { total: 0, authored: 0, inShards: 0 }
    bucket.total += 1
    if (row.status === 'authored') bucket.authored += 1
    if (ruleNames.has(row.name)) bucket.inShards += 1
    byCategory.set(cat, bucket)
  }

  const orphanRules = rules.filter((rule) => !inventory.rows.some((row) => row.name === rule.name)).length
  console.log(`shard rules: ${rules.length}`)
  console.log(`inventory: authored=${byStatus.authored} pending=${byStatus.pending} unsupported=${byStatus.unsupported}`)
  console.log(`orphan shard rules: ${orphanRules}`)
  for (const [cat, bucket] of [...byCategory.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`${cat}: total=${bucket.total} authored=${bucket.authored} inShards=${bucket.inShards}`)
  }
}

if (process.argv[1]?.endsWith('coverage.mjs')) {
  main()
}