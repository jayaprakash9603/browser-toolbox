import { RULESET_PATHS, isAllowlisted, type AdblockState, type RulesetId } from '@/core/adblock'
import { createLogger } from '@/core/logging'
import { getAdblockRuntimeProfile } from '@/platform/adblock/runtime'
import { extensionApi } from '@/platform/browser'

const logger = createLogger('adblock-mobile-network')

type Action = 'block' | 'allow'

interface Rule {
  action: Action
  initiators: string[]
  resourceTypes: Set<string> | null
}

interface MobileIndex {
  byDomain: Map<string, Rule[]>
  ruleCount: number
}

interface RawRule {
  action?: { type?: string }
  condition?: {
    requestDomains?: string[]
    urlFilter?: string
    initiatorDomains?: string[]
    resourceTypes?: string[]
  }
}

const DOMAIN_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/

let currentState: AdblockState | null = null
let attachedHandler: ((details: chrome.webRequest.OnBeforeRequestDetails) => chrome.webRequest.BlockingResponse) | null = null
let index: MobileIndex | null = null
let indexKey = ''

function domainFromFilter(filter: string | undefined): string | null {
  if (!filter?.startsWith('||')) return null
  const host = filter.slice(2).split(/[\^/*|$]/)[0]?.toLowerCase() ?? ''
  return DOMAIN_PATTERN.test(host) ? host : null
}

function toRule(raw: RawRule, action: Action): { domains: string[]; rule: Rule } | null {
  const condition = raw.condition ?? {}
  const domains = (condition.requestDomains ?? []).map((d) => d.toLowerCase())
  const fromFilter = domainFromFilter(condition.urlFilter)
  if (fromFilter) domains.push(fromFilter)
  if (!domains.length) return null
  return {
    domains,
    rule: {
      action,
      initiators: (condition.initiatorDomains ?? []).map((d) => d.toLowerCase()),
      resourceTypes: condition.resourceTypes?.length ? new Set(condition.resourceTypes) : null,
    },
  }
}

export function buildMobileIndex(rawRules: RawRule[]): MobileIndex {
  const byDomain = new Map<string, Rule[]>()
  let ruleCount = 0
  for (const raw of rawRules) {
    const type = raw.action?.type
    const action: Action | null = type === 'allow' ? 'allow' : type === 'block' || type === 'redirect' ? 'block' : null
    if (!action) continue
    const parsed = toRule(raw, action)
    if (!parsed) continue
    ruleCount += 1
    for (const domain of parsed.domains) {
      const list = byDomain.get(domain)
      if (list) list.push(parsed.rule)
      else byDomain.set(domain, [parsed.rule])
    }
  }
  return { byDomain, ruleCount }
}

function hostOf(url: string | undefined): string {
  if (!url) return ''
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ''
  }
}

function domainSuffixes(host: string): string[] {
  const parts = host.split('.')
  const out: string[] = []
  for (let i = 0; i < parts.length - 1; i += 1) out.push(parts.slice(i).join('.'))
  return out
}

function initiatorMatches(rule: Rule, initiatorHost: string): boolean {
  if (!rule.initiators.length) return true
  return domainSuffixes(initiatorHost).some((suffix) => rule.initiators.includes(suffix))
}

export function shouldBlockRequest(
  idx: MobileIndex,
  details: { url: string; type: string; initiatorUrl?: string },
): boolean {
  if (details.type === 'main_frame') return false
  const requestHost = hostOf(details.url)
  if (!requestHost) return false
  const initiatorHost = hostOf(details.initiatorUrl)
  let blocked = false
  for (const suffix of domainSuffixes(requestHost)) {
    const rules = idx.byDomain.get(suffix)
    if (!rules) continue
    for (const rule of rules) {
      if (rule.resourceTypes && !rule.resourceTypes.has(details.type)) continue
      if (!initiatorMatches(rule, initiatorHost)) continue
      if (rule.action === 'allow') return false
      blocked = true
    }
  }
  return blocked
}

type FirefoxRequestOrigins = { documentUrl?: string; originUrl?: string }

function initiatorUrlOf(details: chrome.webRequest.OnBeforeRequestDetails): string | undefined {
  const origins = details as chrome.webRequest.OnBeforeRequestDetails & FirefoxRequestOrigins
  return origins.documentUrl ?? origins.originUrl ?? details.initiator
}

function listener(details: chrome.webRequest.OnBeforeRequestDetails): chrome.webRequest.BlockingResponse {
  const state = currentState
  if (!state || !index) return {}
  const initiatorUrl = initiatorUrlOf(details)
  if (initiatorUrl && isAllowlisted(state.allowlist, initiatorUrl)) return {}
  return shouldBlockRequest(index, { url: details.url, type: details.type, initiatorUrl }) ? { cancel: true } : {}
}

function wantedLists(state: AdblockState): RulesetId[] {
  const lists: RulesetId[] = []
  if (state.lists.ads) lists.push('ads')
  if (state.lists.privacy) lists.push('privacy')
  return lists
}

async function loadIndex(lists: RulesetId[]): Promise<MobileIndex> {
  const raws: RawRule[] = []
  for (const id of lists) {
    const response = await fetch(chrome.runtime.getURL(RULESET_PATHS[id]))
    if (!response.ok) throw new Error(`ruleset ${id} unavailable (${response.status})`)
    raws.push(...((await response.json()) as RawRule[]))
  }
  return buildMobileIndex(raws)
}

function detach(): void {
  const webRequest = extensionApi()?.webRequest
  if (attachedHandler && webRequest?.onBeforeRequest.hasListener(attachedHandler)) {
    webRequest.onBeforeRequest.removeListener(attachedHandler)
  }
  attachedHandler = null
}

async function hasNetworkAccess(): Promise<boolean> {
  const permissions = extensionApi()?.permissions
  if (!permissions?.contains) return false
  return permissions.contains({ origins: ['<all_urls>'], permissions: ['webRequest'] })
}

/**
 * Firefox for Android fallback for the static DNR rulesets: a blocking webRequest listener that
 * matches the same domain rules. Runs only on Firefox for Android, only after the user granted
 * webRequest, and never on Chromium or desktop Firefox.
 */
export async function syncMobileNetworkFallback(state: AdblockState): Promise<void> {
  currentState = state
  const webRequest = extensionApi()?.webRequest
  const profile = getAdblockRuntimeProfile()
  const lists = wantedLists(state)
  const wanted = profile.kind === 'mobile_firefox' && state.enabled && lists.length > 0
  if (!wanted || !webRequest?.onBeforeRequest) {
    detach()
    return
  }
  if (!(await hasNetworkAccess())) {
    detach()
    return
  }
  const key = lists.join(',')
  if (!index || indexKey !== key) {
    try {
      index = await loadIndex(lists)
      indexKey = key
      logger.debug('mobile network index ready', { rules: index.ruleCount })
    } catch (error) {
      logger.warn('mobile network index failed', error)
      detach()
      return
    }
  }
  if (attachedHandler) return
  attachedHandler = listener
  webRequest.onBeforeRequest.addListener(listener, { urls: ['<all_urls>'] }, ['blocking'])
}
