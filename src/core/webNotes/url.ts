import { TRACKING_PARAMS } from './constants'
import { hashString } from './id'
import type { UrlMatchingMode, WebNotePage } from './types'

export interface ParsedPageUrl {
  originalUrl: string
  origin: string
  hostname: string
  pathname: string
  search: string
  hash: string
  normalizedUrl: string
  exactUrl: string
  domainUrl: string
}

function dropTrackingParams(search: string): string {
  if (!search) return ''
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const kept = new URLSearchParams()
  const keys = [...params.keys()].sort()
  for (const key of keys) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) continue
    for (const value of params.getAll(key)) kept.append(key, value)
  }
  const encoded = kept.toString()
  return encoded ? `?${encoded}` : ''
}

export function parsePageUrl(raw: string): ParsedPageUrl | null {
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'file:') return null
    const pathname = url.pathname || '/'
    const exactSearch = url.search
    const normalizedSearch = dropTrackingParams(url.search)
    const hash = url.hash && url.hash !== '#' ? url.hash : ''
    const exactUrl = `${url.origin}${pathname}${exactSearch}${hash}`
    const normalizedUrl = `${url.origin}${pathname}${normalizedSearch}${hash}`
    return {
      originalUrl: url.href,
      origin: url.origin,
      hostname: url.hostname,
      pathname,
      search: url.search,
      hash: url.hash,
      normalizedUrl,
      exactUrl,
      domainUrl: url.origin,
    }
  } catch {
    return null
  }
}

export function matchingUrl(parsed: ParsedPageUrl, mode: UrlMatchingMode): string {
  if (mode === 'exact') return parsed.exactUrl
  if (mode === 'domain') return parsed.domainUrl
  return parsed.normalizedUrl
}

export function pageIdFor(parsed: ParsedPageUrl, mode: UrlMatchingMode, scope: 'page' | 'domain' = 'page'): string {
  if (scope === 'domain' || mode === 'domain') return `d:${parsed.hostname}`
  return `p:${hashString(matchingUrl(parsed, mode))}`
}

export function createPageRecord(
  rawUrl: string,
  title: string,
  mode: UrlMatchingMode,
  now = Date.now(),
  scope: 'page' | 'domain' = 'page',
): WebNotePage | null {
  const parsed = parsePageUrl(rawUrl)
  if (!parsed) return null
  return {
    id: pageIdFor(parsed, mode, scope),
    normalizedUrl: matchingUrl(parsed, mode),
    originalUrl: parsed.originalUrl,
    origin: parsed.origin,
    hostname: parsed.hostname,
    pathname: parsed.pathname,
    title: title.trim() || parsed.hostname,
    createdAt: now,
    updatedAt: now,
    scope,
  }
}

export function isExcludedHost(hostname: string, excluded: string[]): boolean {
  const host = hostname.toLowerCase()
  return excluded.some((entry) => {
    const needle = entry.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]
    if (!needle) return false
    return host === needle || host.endsWith(`.${needle}`)
  })
}
