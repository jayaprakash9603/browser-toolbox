/**
 * Resolve @msim / @msim-upstream / vendor @/ through src/simulator-host/overrides, then vendor.
 */
import { existsSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const overlayRoot = resolve(root, 'src/simulator-host/overrides')
export const vendorSrc = resolve(root, 'vendor/mobile-simulator/src')

const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.css', '.json']

function splitQuery(spec) {
  const i = spec.indexOf('?')
  if (i === -1) return { path: spec, query: '' }
  return { path: spec.slice(0, i), query: spec.slice(i) }
}

function isFile(abs) {
  try {
    return existsSync(abs) && statSync(abs).isFile()
  } catch {
    return false
  }
}

export function resolveFromRoot(dir, rest) {
  const { path: bare, query } = splitQuery(rest.replace(/\\/g, '/').replace(/^\.\//, ''))
  const candidates = [
    ...EXTENSIONS.map((ext) => join(dir, bare + ext)),
    join(dir, bare, 'index.ts'),
    join(dir, bare, 'index.tsx'),
    join(dir, bare, 'index.js'),
  ]
  for (const abs of candidates) {
    if (isFile(abs)) return abs.replace(/\\/g, '/') + query
  }
  return null
}

export function resolveMsim(rest, { overlay = true } = {}) {
  if (overlay) {
    const hit = resolveFromRoot(overlayRoot, rest)
    if (hit) return hit
  }
  return resolveFromRoot(vendorSrc, rest)
}

function importerPath(importer) {
  if (!importer) return ''
  if (importer.startsWith('file:')) {
    try {
      return fileURLToPath(importer).replace(/\\/g, '/')
    } catch {
      return importer.replace(/\\/g, '/').replace(/^file:\/\//, '')
    }
  }
  return importer.replace(/\\/g, '/')
}

function isVendorImporter(importer) {
  return importerPath(importer).includes('/vendor/mobile-simulator/')
}

function overlayForVendorRelative(source, importer) {
  if (!importer || !(source.startsWith('./') || source.startsWith('../'))) return null
  const { path: bare, query } = splitQuery(source)
  const resolved = resolve(dirname(importerPath(importer)), bare).replace(/\\/g, '/')
  const vendor = vendorSrc.replace(/\\/g, '/')
  if (resolved !== vendor && !resolved.startsWith(`${vendor}/`)) return null
  const rest = resolved.slice(vendor.length + 1)
  const hit = resolveFromRoot(overlayRoot, rest)
  return hit ? hit + (hit.includes('?') ? '' : query) : null
}

/** Vite plugin: overlay wins over vendor; toolbox `@/` is left to the `@/` alias. */
export function msimAliasPlugin() {
  return {
    name: 'msim-vendor-overlay',
    enforce: 'pre',
    resolveId: {
      // Before Vite's alias plugin, which would map vendor `@/` onto toolbox `src/`.
      order: 'pre',
      handler(source, importer) {
        if (source === '@msim-upstream' || source.startsWith('@msim-upstream/')) {
          const rest = source === '@msim-upstream' ? '' : source.slice('@msim-upstream/'.length)
          return resolveMsim(rest, { overlay: false })
        }
        if (source === '@msim' || source.startsWith('@msim/')) {
          const rest = source === '@msim' ? '' : source.slice('@msim/'.length)
          return resolveMsim(rest, { overlay: true })
        }
        if ((source === '@' || source.startsWith('@/')) && isVendorImporter(importer)) {
          const rest = source === '@' ? '' : source.slice(2)
          return resolveMsim(rest, { overlay: true })
        }
        return overlayForVendorRelative(source, importer)
      },
    },
  }
}
