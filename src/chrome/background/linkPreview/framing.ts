/** Session rule used only while Link Preview is enabled. */
export const LINK_PREVIEW_FRAMING_RULE_ID = 91_105
export const LINK_PREVIEW_COOKIE_RULE_ID_BASE = 91_106

const RULE_PRIORITY = 3_000
const LINK_PREVIEW_RESOURCE_TYPES = [
  'sub_frame',
  'xmlhttprequest',
] as chrome.declarativeNetRequest.ResourceType[]
const LINK_PREVIEW_COOKIE_RESOURCE_TYPES = [
  'sub_frame',
  'stylesheet',
  'script',
  'image',
  'font',
  'media',
  'xmlhttprequest',
  'other',
] as chrome.declarativeNetRequest.ResourceType[]
const MAX_COOKIE_RULES = 16
const LINK_PREVIEW_COOKIE_RULE_IDS = Array.from(
  { length: MAX_COOKIE_RULES },
  (_, index) => LINK_PREVIEW_COOKIE_RULE_ID_BASE + index,
)
const OWNED_RULE_IDS = [LINK_PREVIEW_FRAMING_RULE_ID, ...LINK_PREVIEW_COOKIE_RULE_IDS]

const STRIP_FRAME_BLOCKING_HEADERS: chrome.declarativeNetRequest.ModifyHeaderInfo[] = [
  { header: 'x-frame-options', operation: 'remove' },
  { header: 'content-security-policy', operation: 'remove' },
  { header: 'content-security-policy-report-only', operation: 'remove' },
  { header: 'cross-origin-embedder-policy', operation: 'remove' },
  { header: 'cross-origin-opener-policy', operation: 'remove' },
  { header: 'cross-origin-resource-policy', operation: 'remove' },
]

interface ActivePreview {
  url: string
}

interface PreviewRuleUpdate {
  allowed: boolean
  active: boolean
  clientId?: string
  url: string
  useSessionCookies: boolean
}

function buildRule(): chrome.declarativeNetRequest.Rule | null {
  const extensionId = globalThis.chrome?.runtime?.id
  if (!extensionId) return null
  return {
    id: LINK_PREVIEW_FRAMING_RULE_ID,
    priority: RULE_PRIORITY,
    action: {
      type: 'modifyHeaders',
      responseHeaders: STRIP_FRAME_BLOCKING_HEADERS,
    },
    condition: {
      initiatorDomains: [extensionId],
      resourceTypes: LINK_PREVIEW_RESOURCE_TYPES,
    },
  }
}

function parsePreviewUrl(url: string): URL | null {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed : null
  } catch {
    return null
  }
}

function cookieHeader(cookies: chrome.cookies.Cookie[]): string {
  const byName = new Map<string, chrome.cookies.Cookie>()
  for (const cookie of cookies) {
    const existing = byName.get(cookie.name)
    if (!existing || cookie.path.length > existing.path.length) byName.set(cookie.name, cookie)
  }
  return [...byName.values()]
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join('; ')
}

/**
 * Builds the request rule that replays cookies into a preview's own document and same-origin
 * resources. The URL filter keeps an HTTPS session from being copied to an HTTP request.
 */
export function buildLinkPreviewCookieRule(
  previewUrl: string,
  headerValue: string,
  id: number = LINK_PREVIEW_COOKIE_RULE_ID_BASE,
): chrome.declarativeNetRequest.Rule | null {
  const target = parsePreviewUrl(previewUrl)
  const extensionId = globalThis.chrome?.runtime?.id
  if (!target || !headerValue || !extensionId) return null
  return {
    id,
    priority: RULE_PRIORITY,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [{ header: 'cookie', operation: 'set', value: headerValue }],
    },
    condition: {
      requestDomains: [target.hostname],
      initiatorDomains: [extensionId, target.hostname],
      resourceTypes: LINK_PREVIEW_COOKIE_RESOURCE_TYPES,
      urlFilter: `|${target.origin}/`,
    },
  }
}

/**
 * Strips frame-blocking response headers for subframes and metadata fetches from extension pages.
 *
 * The XMLHttpRequest resource type keeps the background metadata fetch consistent with the
 * document that the card will frame. The sub-frame match is the part that actually lets a
 * SAMEORIGIN page render inside the card.
 */
export function buildLinkPreviewFramingRules(): chrome.declarativeNetRequest.Rule[] {
  const rule = buildRule()
  return rule ? [rule] : []
}

const activePreviews = new Map<string, ActivePreview>()
let framingAllowed = false
let useSessionCookies = false
let updateQueue: Promise<boolean> = Promise.resolve(true)

async function buildCookieRules(): Promise<chrome.declarativeNetRequest.Rule[]> {
  if (!useSessionCookies || !activePreviews.size) return []
  const permissions = globalThis.chrome?.permissions
  const getAll = globalThis.chrome?.cookies?.getAll
  if (!permissions?.contains || !getAll) return []
  const hasPermission = await permissions.contains({ permissions: ['cookies'] }).catch(() => false)
  if (!hasPermission) return []

  const byOrigin = new Map<string, { previewUrl: string; cookies: chrome.cookies.Cookie[] }>()
  for (const { url } of activePreviews.values()) {
    const target = parsePreviewUrl(url)
    if (!target) continue
    const existing = byOrigin.get(target.origin)
    if (existing) {
      try {
        existing.cookies.push(...(await getAll({ url })))
      } catch {
        // A single unavailable cookie store should not prevent the page from being framed.
      }
      continue
    }
    try {
      byOrigin.set(target.origin, { previewUrl: url, cookies: await getAll({ url }) })
    } catch {
      // A single unavailable cookie store should not prevent the page from being framed.
    }
  }

  return [...byOrigin.values()]
    .slice(0, MAX_COOKIE_RULES)
    .map(({ previewUrl, cookies }, index) =>
      buildLinkPreviewCookieRule(
        previewUrl,
        cookieHeader(cookies),
        LINK_PREVIEW_COOKIE_RULE_IDS[index],
      ),
    )
    .filter((rule): rule is chrome.declarativeNetRequest.Rule => Boolean(rule))
}

async function applyRules(): Promise<boolean> {
  const dnr = globalThis.chrome?.declarativeNetRequest
  if (!dnr?.updateSessionRules || !globalThis.chrome?.runtime?.id) return false
  try {
    const addRules = framingAllowed
      ? [...buildLinkPreviewFramingRules(), ...(await buildCookieRules())]
      : []
    await dnr.updateSessionRules({
      removeRuleIds: OWNED_RULE_IDS,
      addRules,
    })
    return true
  } catch {
    return false
  }
}

function enqueueRulesUpdate(): Promise<boolean> {
  const run = updateQueue.then(() => applyRules())
  updateQueue = run.catch(() => false)
  return run
}

export function setLinkPreviewFramingAllowed(
  allowed: boolean,
  sessionCookies = false,
): Promise<boolean> {
  framingAllowed = allowed
  useSessionCookies = allowed && sessionCookies
  if (!allowed) activePreviews.clear()
  return enqueueRulesUpdate()
}

export function updateLinkPreviewFramingTarget(update: PreviewRuleUpdate): Promise<boolean> {
  framingAllowed = update.allowed
  useSessionCookies = update.allowed && update.useSessionCookies
  const key = update.clientId || update.url
  if (!update.allowed) {
    activePreviews.clear()
  } else if (update.active) {
    if (parsePreviewUrl(update.url)) activePreviews.set(key, { url: update.url })
  } else {
    const current = activePreviews.get(key)
    if (current?.url === update.url) activePreviews.delete(key)
  }
  return enqueueRulesUpdate()
}
