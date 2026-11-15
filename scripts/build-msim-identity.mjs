import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'vite'

import { msimAliasPlugin } from './msim-alias.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outfile = resolve(root, 'public/content/msim-identity.js')

await build({
  configFile: false,
  root,
  plugins: [msimAliasPlugin()],
  build: {
    emptyOutDir: false,
    outDir: resolve(root, 'public/content'),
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

console.log(`[simulator] wrote ${outfile}`)
