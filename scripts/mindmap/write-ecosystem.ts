/* Writes the software ecosystem sample map to docs/mind-map/samples. Run with:
 *   node --experimental-strip-types scripts/mindmap/write-ecosystem.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildEcosystem, computeStats } from '../../src/core/mindmap/sample/ecosystem.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const target = resolve(root, 'docs/mind-map/samples/software-ecosystem.json')

const document = buildEcosystem()
const text = `${JSON.stringify(document, null, 1)}\n`
mkdirSync(dirname(target), { recursive: true })
writeFileSync(target, text, 'utf8')
const stats = computeStats(document)
console.log(`wrote ${target} (${text.length} bytes)`)
console.log(JSON.stringify(stats, null, 2))
