/**
 * Resolve @letxpath and @letxpath-upstream through src/letxpath-host, then vendor/letxpath.
 * Vendor-relative imports (./state, ../utils) follow the same overrides, so one override replaces an upstream module everywhere.
 */
import { existsSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const hostRoot = resolve(root, 'src/letxpath-host')
export const overridesRoot = resolve(hostRoot, 'overrides')
export const vendorRoot = resolve(root, 'vendor/letxpath')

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

/** Overlay (overrides, then host modules) wins over vendor. Upstream-only lookups skip the overlay. */
export function resolveLetXPath(rest, { overlay = true } = {}) {
  if (overlay) {
    const override = resolveFromRoot(overridesRoot, rest)
    if (override) return override
    const host = resolveFromRoot(hostRoot, rest)
    if (host) return host
  }
  return resolveFromRoot(vendorRoot, rest)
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

function overrideForVendorRelative(source, importer) {
  if (!importer || !(source.startsWith('./') || source.startsWith('../'))) return null
  const { path: bare, query } = splitQuery(source)
  const resolved = resolve(dirname(importerPath(importer)), bare).replace(/\\/g, '/')
  const vendor = vendorRoot.replace(/\\/g, '/')
  if (resolved !== vendor && !resolved.startsWith(`${vendor}/`)) return null
  const hit = resolveFromRoot(overridesRoot, resolved.slice(vendor.length + 1))
  return hit ? hit + (hit.includes('?') ? '' : query) : null
}

/** Vite plugin: overlay wins over vendor for @letxpath, and vendor-relative imports honor overrides. */
export function letxpathAliasPlugin() {
  return {
    name: 'letxpath-vendor-overlay',
    enforce: 'pre',
    resolveId: {
      // Before Vite's own resolution, so the overlay wins over any same-named package.
      order: 'pre',
      handler(source, importer) {
        if (source === '@letxpath-upstream' || source.startsWith('@letxpath-upstream/')) {
          const rest = source === '@letxpath-upstream' ? '' : source.slice('@letxpath-upstream/'.length)
          return resolveLetXPath(rest, { overlay: false })
        }
        if (source === '@letxpath' || source.startsWith('@letxpath/')) {
          const rest = source === '@letxpath' ? '' : source.slice('@letxpath/'.length)
          return resolveLetXPath(rest, { overlay: true })
        }
        return overrideForVendorRelative(source, importer)
      },
    },
  }
}
