import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'vite'

import { msimAliasPlugin } from './msim-alias.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outfile = resolve(root, 'public/content/msim-identity.js')
const LOCKED = new Set(['UNKNOWN', 'EBUSY', 'EPERM', 'EACCES'])

function isLockError(error) {
  if (LOCKED.has(error?.code)) return true
  const text = String(error?.message ?? error ?? '')
  return text.includes('1224') || text.includes('user-mapped section')
}

async function replaceLocked(from, to) {
  const next = await readFile(from)
  try {
    const prev = await readFile(to)
    if (Buffer.compare(prev, next) === 0) return
  } catch {
    /* dest missing */
  }
  for (let attempt = 0; ; attempt++) {
    try {
      await writeFile(to, next)
      return
    } catch (error) {
      if (attempt >= 10 || !isLockError(error)) throw error
      await new Promise((resolveWait) => setTimeout(resolveWait, 200 * (attempt + 1)))
    }
  }
}

const tmp = await mkdtemp(join(tmpdir(), 'msim-identity-'))
try {
  await build({
    configFile: false,
    root,
    plugins: [msimAliasPlugin()],
    build: {
      emptyOutDir: false,
      outDir: tmp,
      lib: {
        entry: resolve(root, 'src/simulator-host/content/msim-identity-entry.ts'),
        formats: ['iife'],
        name: '__MSIM_IDENTITY__',
        fileName: () => 'msim-identity.js',
      },
      rollupOptions: {
        output: {
          extend: true,
        },
      },
      write: true,
      copyPublicDir: false,
      minify: true,
      reportCompressedSize: false,
    },
    logLevel: 'warn',
  })
  await replaceLocked(join(tmp, 'msim-identity.js'), outfile)
} finally {
  await rm(tmp, { recursive: true, force: true }).catch(() => undefined)
}

console.log(`[simulator] wrote ${outfile}`)
