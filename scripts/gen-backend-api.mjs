import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'src', 'generated', 'backend')
const specPath = join(outDir, 'openapi.json')
const typesPath = join(outDir, 'schema.ts')

const defaultUrl = 'http://127.0.0.1:8000/api/v1/openapi.json'
const url = process.env.BT_API_URL ?? defaultUrl

async function main() {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch OpenAPI from ${url}: ${response.status} ${response.statusText}`)
  }
  const document = await response.json()
  await mkdir(outDir, { recursive: true })
  await writeFile(specPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8')

  await new Promise((resolve, reject) => {
    const child = spawn(
      process.platform === 'win32' ? 'npx.cmd' : 'npx',
      ['openapi-typescript', specPath, '-o', typesPath],
      { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' },
    )
    child.on('error', reject)
    child.on('exit', (code) => {
      if (code === 0) resolve(undefined)
      else reject(new Error(`openapi-typescript exited with ${code}`))
    })
  })

  console.log(`Wrote ${typesPath}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})