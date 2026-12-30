/**
 * Resolve @mindelixir and @mindelixir-upstream through src/mindmap-host, then vendor/mind-elixir/src.
 * Vendor-relative imports (./utils/dom) follow the same overrides, so one override replaces an upstream module everywhere.
 * Mirrors scripts/letxpath-alias.mjs.
 */
import { existsSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const hostRoot = resolve(root, 'src/mindmap-host')
export const overridesRoot = resolve(hostRoot, 'overrides')
export const vendorSrc = resolve(root, 'vendor/mind-elixir/src')

const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.mjs', '.css', '.json']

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
export function resolveMindElixir(rest, { overlay = true } = {}) {
  if (overlay) {
    const override = resolveFromRoot(overridesRoot, rest)
    if (override) return override
    const host = resolveFromRoot(hostRoot, rest)
    if (host) return host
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

function overrideForVendorRelative(source, importer) {
  if (!importer || !(source.startsWith('./') || source.startsWith('../'))) return null
  const { path: bare, query } = splitQuery(source)
  const resolved = resolve(dirname(importerPath(importer)), bare).replace(/\\/g, '/')
  const vendor = vendorSrc.replace(/\\/g, '/')
  if (resolved !== vendor && !resolved.startsWith(`${vendor}/`)) return null
  const hit = resolveFromRoot(overridesRoot, resolved.slice(vendor.length + 1))
  return hit ? hit + (hit.includes('?') ? '' : query) : null
}

/** Vite plugin: overlay wins over vendor for @mindelixir, and vendor-relative imports honor overrides. */
export function mindElixirAliasPlugin() {
  return {
    name: 'mindelixir-vendor-overlay',
    enforce: 'pre',
    resolveId: {
      order: 'pre',
      handler(source, importer) {
        if (source === '@mindelixir-upstream' || source.startsWith('@mindelixir-upstream/')) {
          const rest = source === '@mindelixir-upstream' ? '' : source.slice('@mindelixir-upstream/'.length)
          return resolveMindElixir(rest, { overlay: false })
        }
        if (source === '@mindelixir' || source.startsWith('@mindelixir/')) {
          const rest = source === '@mindelixir' ? '' : source.slice('@mindelixir/'.length)
          return resolveMindElixir(rest, { overlay: true })
        }
        return overrideForVendorRelative(source, importer)
      },
    },
  }
}
