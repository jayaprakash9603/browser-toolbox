import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { TECH_RULES } from '../../src/core/engines/techStack/rules/index.ts'

const outPath = path.join(
  fileURLToPath(new URL('../../src/core/engines/techStack/catalog/legacy-rules.json', import.meta.url)),
)

fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, `${JSON.stringify({ exportedAt: new Date().toISOString(), rules: TECH_RULES }, null, 2)}\n`)
console.log(`legacy rules: ${TECH_RULES.length} -> ${outPath}`)