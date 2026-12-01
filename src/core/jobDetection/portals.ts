import type { PortalMatchResult, PortalPattern } from './types'
import {
  type CompiledPortal,
  compileBuiltinPortals,
  companyCareerPathRegex,
  companyCareerSubdomainRegex,
  DEFAULT_PORTAL_REGISTRY,
  hostMatchesAny,
  jobQueryKeySet,
  normalizeHost,
} from './portalRegistry'

// Built-in portals come from rules/portals.json (validated by portalRegistry.ts).
const BUILTIN_PORTALS: readonly CompiledPortal[] = compileBuiltinPortals(DEFAULT_PORTAL_REGISTRY)
const CAREER_SUBDOMAIN_RE = companyCareerSubdomainRegex(DEFAULT_PORTAL_REGISTRY.companyCareers)
const CAREER_PATH_RE = companyCareerPathRegex(DEFAULT_PORTAL_REGISTRY.companyCareers)
const JOB_QUERY_KEYS = jobQueryKeySet(DEFAULT_PORTAL_REGISTRY.companyCareers)

const TRACKING_QUERY_PREFIXES = ['utm_', 'fbclid', 'gclid', 'mc_', 'hs_', 'trk', 'refid', 'ebp', 'ref_src', 'lipi', 'lici']

const TRACKING_QUERY_EXACT = new Set([
  'ref',
  'source',
  'src',
  'campaign',
  'medium',
  'referer',
  'referrer',
  'trackingid',
  'trk',
  'trkinfo',
  'ebp',
  'gh_src',
  'lever-source',
  'lever-origin',
  'iis',
  'iisn',
])

function safeRegex(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern, 'i')
  } catch {
    return null
  }
}

export function isDomainBlocked(url: string, blockedDomains: readonly string[]): boolean {
  if (!blockedDomains.length) return false
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return false
  }
  return blockedDomains.some((entry) => {
    const clean = entry.trim().toLowerCase().replace(/^www\./, '')
    if (!clean) return false
    return host === clean || host.endsWith(`.${clean}`)
  })
}

export function canonicalizeJobUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    parsed.hash = ''
    const kept: Array<[string, string]> = []
    parsed.searchParams.forEach((value, key) => {
      const lower = key.toLowerCase()
      if (TRACKING_QUERY_EXACT.has(lower)) return
      if (TRACKING_QUERY_PREFIXES.some((prefix) => lower.startsWith(prefix))) return
      kept.push([key, value])
    })
    kept.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
    parsed.search = ''
    for (const [k, v] of kept) parsed.searchParams.append(k, v)
    parsed.hostname = parsed.hostname.toLowerCase()
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1)
    }
    return parsed.toString()
  } catch {
    return rawUrl.trim()
  }
}

/**
 * Returns the ATS host (registry entry) an embedded iframe points to, or null.
 * Uses the iframe's parsed hostname with exact-or-subdomain matching, so a
 * random URL that merely contains an ATS name in its path does not match.
 */
export function detectEmbeddedAtsFrame(doc?: Document | null): string | null {
  if (!doc) return null
  const atsPortals = BUILTIN_PORTALS.filter((portal) => portal.ats)
  const iframes = doc.querySelectorAll<HTMLIFrameElement>('iframe[src], iframe[data-src]')
  for (const frame of iframes) {
    const src = frame.getAttribute('src') || frame.getAttribute('data-src') || ''
    let host: string | null = null
    try {
      host = normalizeHost(new URL(src, 'https://invalid.local').hostname)
    } catch {
      host = null
    }
    if (!host) continue
    for (const portal of atsPortals) {
      const matched = portal.hosts.find((candidate) => host === candidate || host!.endsWith(`.${candidate}`))
      if (matched) return matched
    }
  }
  return null
}

function emptyMatch(canonicalUrl: string, embeddedAtsFrame: string | null): PortalMatchResult {
  return {
    matched: false,
    portalId: null,
    portalName: null,
    isKnownPortal: false,
    isAts: false,
    isCareerPath: false,
    hasJobQueryHint: false,
    embeddedAtsFrame,
    canonicalUrl,
    score: 0,
  }
}

export function matchJobPortal(
  rawUrl: string,
  customPatterns: readonly PortalPattern[] = [],
  doc?: Document | null,
): PortalMatchResult {
  const canonicalUrl = canonicalizeJobUrl(rawUrl)
  const embeddedAtsFrame = detectEmbeddedAtsFrame(doc)

  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return emptyMatch(canonicalUrl, embeddedAtsFrame)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return emptyMatch(canonicalUrl, null)
  }

  const host = parsed.hostname.toLowerCase()
  const pathWithHash = `${parsed.pathname}${parsed.hash}`

  let hasJobQueryHint = false
  parsed.searchParams.forEach((_val, key) => {
    if (JOB_QUERY_KEYS.has(key.toLowerCase())) hasJobQueryHint = true
  })

  // User-configured patterns keep their regex form (validated by safeRegex).
  for (const pattern of customPatterns.filter((p) => p.enabled !== false)) {
    const hostRe = safeRegex(pattern.hostPattern)
    if (!hostRe || !hostRe.test(host)) continue
    if (pattern.pathPattern) {
      const pathRe = safeRegex(pattern.pathPattern)
      if (pathRe && !pathRe.test(pathWithHash) && !hasJobQueryHint) continue
    }
    return {
      matched: true,
      portalId: pattern.id,
      portalName: pattern.name,
      isKnownPortal: true,
      isAts: Boolean(pattern.ats),
      isCareerPath: CAREER_SUBDOMAIN_RE.test(host) || CAREER_PATH_RE.test(parsed.pathname),
      hasJobQueryHint,
      embeddedAtsFrame,
      canonicalUrl,
      score: pattern.ats ? 95 : 88,
    }
  }

  // Built-in registry: exact host or validated subdomain, then optional path rules.
  for (const portal of BUILTIN_PORTALS) {
    if (!hostMatchesAny(host, portal.hosts)) continue
    if (portal.pathRegexes.length > 0) {
      const pathOk = portal.pathRegexes.some((re) => re.test(pathWithHash))
      if (!pathOk && !hasJobQueryHint) continue
    }
    return {
      matched: true,
      portalId: portal.id,
      portalName: portal.name,
      isKnownPortal: true,
      isAts: portal.ats,
      isCareerPath: CAREER_SUBDOMAIN_RE.test(host) || CAREER_PATH_RE.test(parsed.pathname),
      hasJobQueryHint,
      embeddedAtsFrame,
      canonicalUrl,
      score: portal.ats ? 95 : 88,
    }
  }

  const isCareerSubdomain = CAREER_SUBDOMAIN_RE.test(host)
  const isCareerPath = CAREER_PATH_RE.test(parsed.pathname) || CAREER_PATH_RE.test(parsed.hash)

  let score = 0
  if (embeddedAtsFrame) score += 75
  if (isCareerSubdomain) score += 65
  if (isCareerPath) score += 55
  if (hasJobQueryHint) score += 35
  score = Math.min(100, score)

  const matched = score >= 35
  const fallbackName = embeddedAtsFrame
    ? `Embedded ATS (${embeddedAtsFrame})`
    : matched
      ? deriveCompanyNameFromHost(host)
      : null

  return {
    matched,
    portalId: embeddedAtsFrame ? `embedded:${embeddedAtsFrame}` : matched ? 'company_careers' : null,
    portalName: fallbackName,
    isKnownPortal: false,
    isAts: Boolean(embeddedAtsFrame),
    isCareerPath: isCareerSubdomain || isCareerPath,
    hasJobQueryHint,
    embeddedAtsFrame,
    canonicalUrl,
    score,
  }
}

export function deriveCompanyNameFromHost(hostname: string): string {
  const clean = hostname
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/^(careers|career|jobs|job|apply|talent|recruiting|recruitment|hiring|join|boards|app)\./, '')
  const parts = clean.split('.').filter(Boolean)
  const base = parts.length >= 2 ? parts[0] : clean
  return base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function extractDomainFromUrl(rawUrl: string): string | null {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '')
    return host || null
  } catch {
    return null
  }
}
