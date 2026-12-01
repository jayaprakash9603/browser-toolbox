/**
 * Portal registry: loads and validates `rules/portals.json`, then compiles it into
 * matchers. Invalid entries are skipped and reported in `issues`; they never throw,
 * so one bad row cannot break detection on every page.
 *
 * Host rules are exact-or-subdomain only (`linkedin.com` matches `www.linkedin.com`,
 * never `linkedin.com.evil.test` or a brand name inside a path or query string).
 */

import rawRegistry from './rules/portals.json'
import { compileRuleRegex } from './pageRules'

export type PortalKind = 'job_board' | 'ats'

export interface PortalRule {
  id: string
  name: string
  kind: PortalKind
  enabled: boolean
  hosts: string[]
  pathPatterns: string[]
}

export interface CompanyCareerRules {
  subdomainLabels: string[]
  pathTokens: string[]
  jobQueryKeys: string[]
}

export interface PortalRegistry {
  version: string
  updatedAt: string
  portals: PortalRule[]
  companyCareers: CompanyCareerRules
}

export interface CompiledPortal {
  id: string
  name: string
  ats: boolean
  hosts: string[]
  pathRegexes: RegExp[]
}

export interface RegistryValidationResult {
  registry: PortalRegistry
  issues: string[]
}

const ID_RE = /^[a-z0-9_]{2,40}$/
const LABEL_RE = /^[a-z0-9-]{2,40}$/
const HOST_RE = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.[a-z0-9-]{1,63}(?<!-))+$/
const MAX_PATTERNS_PER_PORTAL = 20

/** Lowercases, strips a trailing dot and a leading "www.", and rejects anything that is not a bare hostname. */
export function normalizeHost(raw: string): string | null {
  if (typeof raw !== 'string') return null
  const host = raw.trim().toLowerCase().replace(/\.$/, '').replace(/^www\./, '')
  return HOST_RE.test(host) ? host : null
}

/** Exact host or a subdomain of it. */
export function hostMatchesAny(host: string, hosts: readonly string[]): boolean {
  return hosts.some((candidate) => host === candidate || host.endsWith(`.${candidate}`))
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) return null
  return value as string[]
}

export function validatePortalRegistry(input: unknown): RegistryValidationResult {
  const issues: string[] = []
  const obj = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>

  const version = typeof obj.version === 'string' && obj.version.length > 0 ? obj.version : 'unversioned'
  if (version === 'unversioned') issues.push('registry: missing version')
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : ''

  const portals: PortalRule[] = []
  const seen = new Set<string>()
  const rawPortals = Array.isArray(obj.portals) ? obj.portals : []
  if (!Array.isArray(obj.portals)) issues.push('registry: "portals" must be an array')

  rawPortals.forEach((entry, index) => {
    const where = `portal[${index}]`
    const p = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    const id = typeof p.id === 'string' ? p.id : ''
    if (!ID_RE.test(id)) return void issues.push(`${where}: invalid id "${id}"`)
    if (seen.has(id)) return void issues.push(`${where}: duplicate id "${id}"`)
    if (typeof p.name !== 'string' || p.name.trim().length === 0) {
      return void issues.push(`${where} (${id}): name is required`)
    }
    if (p.kind !== 'job_board' && p.kind !== 'ats') {
      return void issues.push(`${where} (${id}): kind must be job_board or ats`)
    }
    const rawHosts = stringArray(p.hosts)
    if (!rawHosts || rawHosts.length === 0) return void issues.push(`${where} (${id}): hosts are required`)
    const hosts: string[] = []
    for (const h of rawHosts) {
      const normalized = normalizeHost(h)
      if (normalized) hosts.push(normalized)
      else issues.push(`${where} (${id}): invalid host "${h}"`)
    }
    if (hosts.length === 0) return void issues.push(`${where} (${id}): no valid hosts`)

    const rawPaths = p.pathPatterns === undefined ? [] : stringArray(p.pathPatterns)
    if (!rawPaths) return void issues.push(`${where} (${id}): pathPatterns must be strings`)
    if (rawPaths.length > MAX_PATTERNS_PER_PORTAL) {
      return void issues.push(`${where} (${id}): too many pathPatterns`)
    }
    // A portal with a broken path rule is skipped entirely: keeping it would turn a
    // path-restricted portal into one that matches every page on its host.
    const unsafe = rawPaths.filter((pattern) => compileRuleRegex(pattern) === null)
    if (unsafe.length > 0) {
      for (const pattern of unsafe) issues.push(`${where} (${id}): unsafe or invalid pathPattern "${pattern}"`)
      return void issues.push(`${where} (${id}): skipped because of invalid pathPattern`)
    }
    const pathPatterns = rawPaths

    seen.add(id)
    portals.push({
      id,
      name: p.name.trim(),
      kind: p.kind,
      enabled: p.enabled !== false,
      hosts,
      pathPatterns,
    })
  })

  const cc = (obj.companyCareers && typeof obj.companyCareers === 'object' ? obj.companyCareers : {}) as Record<string, unknown>
  const labels = (stringArray(cc.subdomainLabels) ?? []).filter((label) => {
    const ok = LABEL_RE.test(label)
    if (!ok) issues.push(`companyCareers: invalid subdomain label "${label}"`)
    return ok
  })
  const pathTokens = (stringArray(cc.pathTokens) ?? []).filter((token) => {
    const ok = compileRuleRegex(token) !== null
    if (!ok) issues.push(`companyCareers: unsafe path token "${token}"`)
    return ok
  })
  const jobQueryKeys = (stringArray(cc.jobQueryKeys) ?? []).map((k) => k.toLowerCase())

  return {
    registry: {
      version,
      updatedAt,
      portals,
      companyCareers: { subdomainLabels: labels, pathTokens, jobQueryKeys },
    },
    issues,
  }
}

const defaultResult = validatePortalRegistry(rawRegistry)

/** The registry shipped with the extension, validated once at module load. */
export const DEFAULT_PORTAL_REGISTRY: PortalRegistry = defaultResult.registry
export const DEFAULT_PORTAL_REGISTRY_ISSUES: readonly string[] = defaultResult.issues

/** Compiles enabled portals into matchers. Path regexes were validated during load. */
export function compileBuiltinPortals(registry: PortalRegistry = DEFAULT_PORTAL_REGISTRY): CompiledPortal[] {
  return registry.portals
    .filter((portal) => portal.enabled)
    .map((portal) => ({
      id: portal.id,
      name: portal.name,
      ats: portal.kind === 'ats',
      hosts: portal.hosts,
      pathRegexes: portal.pathPatterns
        .map((pattern) => compileRuleRegex(pattern))
        .filter((re): re is RegExp => re !== null),
    }))
}

/** Matches `(^|.)label.` at the start of a hostname, e.g. `jobs.` or `careers.`. */
export function companyCareerSubdomainRegex(config: CompanyCareerRules = DEFAULT_PORTAL_REGISTRY.companyCareers): RegExp {
  const alternatives = config.subdomainLabels.map(escapeRegex).join('|') || 'a^'
  return new RegExp(`^(?:${alternatives})\\.`, 'i')
}

/** Matches a career-like path segment, e.g. `/careers`, `/de/karriere`, `/jobs/`. */
export function companyCareerPathRegex(config: CompanyCareerRules = DEFAULT_PORTAL_REGISTRY.companyCareers): RegExp {
  const alternatives = config.pathTokens.map((token) => `(?:${token})`).join('|') || 'a^'
  return new RegExp(`\\/(?:${alternatives})(?:\\/|$|[?#])`, 'i')
}

export function jobQueryKeySet(config: CompanyCareerRules = DEFAULT_PORTAL_REGISTRY.companyCareers): Set<string> {
  return new Set(config.jobQueryKeys)
}
