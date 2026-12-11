import { proceedOnceRuleId } from '@/core/protection'
import { createLogger } from '@/core/logging'

const logger = createLogger('protection-one-use')

const SESSION_KEY = 'protectionOneUseExceptions'
export const ONE_USE_EXCEPTION_TTL_MS = 30_000

export interface OneUseException {
  tabId: number
  origin: string
  host: string
  expiresAt: number
}

function httpOrigin(url: string): { origin: string; host: string } | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return { origin: parsed.origin, host: parsed.hostname.replace(/^www\./, '').toLowerCase() }
  } catch {
    return null
  }
}

async function loadExceptions(): Promise<OneUseException[]> {
  const stored = await chrome.storage.session.get(SESSION_KEY)
  return (stored[SESSION_KEY] as OneUseException[] | undefined) ?? []
}

async function saveExceptions(list: OneUseException[]): Promise<void> {
  await chrome.storage.session.set({ [SESSION_KEY]: list })
}

async function releaseProceedRule(host: string): Promise<void> {
  try {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [proceedOnceRuleId(host)] })
  } catch (error) {
    logger.warn('release proceed rule failed', error)
  }
}

export async function sweepExpiredExceptions(now = Date.now()): Promise<void> {
  const list = await loadExceptions()
  const live = list.filter((item) => item.expiresAt > now)
  const expired = list.filter((item) => item.expiresAt <= now)
  if (!expired.length) return
  await saveExceptions(live)
  for (const item of expired) {
    if (!live.some((other) => other.host === item.host)) await releaseProceedRule(item.host)
  }
}

export async function grantOneUseException(tabId: number, url: string, now = Date.now()): Promise<boolean> {
  if (tabId < 0) return false
  const target = httpOrigin(url)
  if (!target) return false
  await sweepExpiredExceptions(now)
  const list = (await loadExceptions()).filter((item) => item.tabId !== tabId)
  list.push({ tabId, origin: target.origin, host: target.host, expiresAt: now + ONE_USE_EXCEPTION_TTL_MS })
  await saveExceptions(list)
  return true
}

export async function consumeOneUseException(tabId: number, url: string, now = Date.now()): Promise<boolean> {
  const target = httpOrigin(url)
  if (!target) return false
  const list = await loadExceptions()
  const match = list.find((item) => item.tabId === tabId && item.origin === target.origin && item.expiresAt > now)
  if (!match) return false
  await saveExceptions(list.filter((item) => item !== match))
  if (!list.some((item) => item !== match && item.host === match.host && item.expiresAt > now)) {
    await releaseProceedRule(match.host)
  }
  return true
}

export async function dropExceptionsForTab(tabId: number): Promise<void> {
  const list = await loadExceptions()
  const kept = list.filter((item) => item.tabId !== tabId)
  if (kept.length === list.length) return
  await saveExceptions(kept)
  for (const item of list.filter((other) => other.tabId === tabId)) {
    if (!kept.some((other) => other.host === item.host)) await releaseProceedRule(item.host)
  }
}
