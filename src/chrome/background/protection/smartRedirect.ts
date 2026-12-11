import {
  buildLogEntry,
  classifyRedirect,
  getProtectionState,
  hostOfHttpUrl,
  isExtensionOrAboutUrl,
  isTrustedHost,
  isTrustedSiteHost,
  mergeWorkflowPolicies,
  allowSite,
  openedTabRecord,
  primaryRedirectReasonLabel,
  recordProtectionBlock,
  shouldBlockOpenedTabNavigation,
  siteOfUrl,
  type OpenedTabRecord,
  type ProtectionState,
  type RedirectContext,
} from '@/core/protection'
import { threatCategoryForHost } from '@/chrome/background/protection/rules'
import { clearSuspiciousFlag, flagSuspiciousNavigation } from './suspiciousTabs'
import { previousDocumentUrl, rememberDocumentUrl } from './redirectStore'
import {
  consumeOneUseException,
  dropExceptionsForTab,
  grantOneUseException,
} from './oneUseExceptions'
import { createLogger } from '@/core/logging'

import {
  appendRedirectLogEntry,
  clearTabRedirectState,
  gestureAt,
  getRedirectSession,
  metaRefreshSignal,
  noteRedirectHop,
  openerTabId,
  persistSessionAfterVerdict,
  recordRedirectGesture,
  replaceTabRedirectState,
  setOpenerTab,
} from './redirectStore'
import { loadProtectionState } from './stateCache'

const logger = createLogger('protection-opened-tabs')
const SESSION_KEY = 'protectionOpenedTabs'

let records: Map<number, OpenedTabRecord> | null = null

async function loadOpenedRecords(): Promise<Map<number, OpenedTabRecord>> {
  if (records) return records
  const stored = await chrome.storage.session.get(SESSION_KEY)
  const raw = (stored[SESSION_KEY] ?? {}) as Record<string, OpenedTabRecord>
  records = new Map(Object.entries(raw).map(([id, record]) => [Number(id), record]))
  return records
}

async function saveOpenedRecords(): Promise<void> {
  if (!records) return
  await chrome.storage.session.set({ [SESSION_KEY]: Object.fromEntries(records) })
}

function blockedUrl(params: {
  opener: string
  fromHost: string
  toHost: string
  target: string
  risk: string
  classification: string
  reason: string
  logId: string
}): string {
  const query = new URLSearchParams({
    mode: 'redirect',
    opener: params.opener,
    from: params.fromHost,
    to: params.toHost,
    risk: params.risk,
    classification: params.classification,
    reason: params.reason,
    logId: params.logId,
  })
  return chrome.runtime.getURL(`blocked.html?${query}#${params.target}`)
}

async function buildContext(
  details: chrome.webNavigation.WebNavigationTransitionCallbackDetails,
  record: OpenedTabRecord | null,
  sourceUrl: string | undefined,
  state: ProtectionState,
): Promise<RedirectContext | null> {
  if (!state.enabled) return null
  const destUrl = details.url
  if (isExtensionOrAboutUrl(destUrl)) return null
  const destSite = siteOfUrl(destUrl)
  if (!destSite) return null
  const now = Date.now()
  const openerId = await openerTabId(details.tabId)
  const tabGesture = await gestureAt(details.tabId)
  const openerGesture = openerId != null ? await gestureAt(openerId) : 0
  let openerHost: string | null = null
  if (openerId != null) {
    try {
      const openerTab = await chrome.tabs.get(openerId)
      openerHost = hostOfHttpUrl(openerTab.url ?? undefined)
    } catch {
      openerHost = null
    }
  }
  const destHost = hostOfHttpUrl(destUrl)
  const threat = destHost ? await threatCategoryForHost(destHost) : null
  const hopCount = await noteRedirectHop(details.tabId, now, isObservedRedirect(details))
  const session = await getRedirectSession(details.tabId)
  const policies = mergeWorkflowPolicies(state.workflowHosts)

  return {
    sourceUrl,
    destUrl,
    sourceHost: hostOfHttpUrl(sourceUrl),
    destHost,
    sourceSite: siteOfUrl(sourceUrl),
    destSite,
    initiatingSite: record?.openerSite ?? siteOfUrl(sourceUrl),
    initiatingHost: openerHost ?? hostOfHttpUrl(sourceUrl),
    tabId: details.tabId,
    openerTabId: openerId,
    transitionType: details.transitionType,
    transitionQualifiers: details.transitionQualifiers,
    metaRefresh: await metaRefreshSignal(details.tabId),
    lastGestureTabAt: tabGesture,
    lastGestureOpenerAt: openerGesture,
    now,
    session,
    recentHopCount: hopCount,
    destThreatCategory: threat,
    isTrustedDest: isTrustedHost(state.trusted, destUrl),
    isTrustedSource:
      isTrustedHost(state.trusted, sourceUrl) ||
      isTrustedSiteHost(state.trusted, record?.openerSite) ||
      isTrustedSiteHost(state.trusted, openerHost) ||
      isTrustedSiteHost(state.trusted, hostOfHttpUrl(sourceUrl)),
    isOpenedTab: record != null,
    workflowHosts: policies,
    settings: state.redirectProtection,
  }
}

async function onCreated(details: chrome.webNavigation.WebNavigationSourceCallbackDetails): Promise<void> {
  const state = await loadProtectionState()
  if (!state.enabled || !state.openedTabGuard) return
  const opener = await chrome.tabs.get(details.sourceTabId).catch(() => null)
  const record = openedTabRecord(opener?.url, details.url)
  if (!record) return
  const map = await loadOpenedRecords()
  map.set(details.tabId, record)
  await saveOpenedRecords()
  await setOpenerTab(details.tabId, details.sourceTabId)
}

function isObservedRedirect(details: chrome.webNavigation.WebNavigationTransitionCallbackDetails): boolean {
  const qualifiers = details.transitionQualifiers ?? []
  return qualifiers.includes('server_redirect') || qualifiers.includes('client_redirect')
}

function isTrustedFlow(
  state: ProtectionState,
  destUrl: string,
  sourceUrl: string | undefined,
  record: OpenedTabRecord | null,
): boolean {
  if (isTrustedHost(state.trusted, destUrl)) return true
  if (sourceUrl && isTrustedHost(state.trusted, sourceUrl)) return true
  return Boolean(record && isTrustedSiteHost(state.trusted, record.openerSite))
}

async function onCommitted(details: chrome.webNavigation.WebNavigationTransitionCallbackDetails): Promise<void> {
  if (details.frameId !== 0) return
  if (isExtensionOrAboutUrl(details.url)) return
  clearSuspiciousFlag(details.tabId)
  const previousUrl = await previousDocumentUrl(details.tabId)
  try {
    if (await consumeOneUseException(details.tabId, details.url)) return
    await evaluateCommittedDocument(details, previousUrl)
  } finally {
    await rememberDocumentUrl(details.tabId, details.url)
  }
}

async function evaluateCommittedDocument(
  details: chrome.webNavigation.WebNavigationTransitionCallbackDetails,
  previousUrl: string | undefined,
): Promise<void> {
  const state = await loadProtectionState()
  if (!state.enabled) return

  const map = await loadOpenedRecords()
  const record = map.get(details.tabId) ?? null
  const smart = state.redirectProtection.enabled
  const watchOpened = state.openedTabGuard

  if (!smart && !watchOpened) return
  if (!smart && !record) return

  const sourceUrl = previousUrl && previousUrl !== details.url ? previousUrl : undefined
  const destThreat =
    smart && state.redirectProtection.blockMalicious
      ? await threatCategoryForHost(hostOfHttpUrl(details.url) ?? '')
      : null
  if (!destThreat && isTrustedFlow(state, details.url, sourceUrl, record)) return

  if (smart) {
    const ctx = await buildContext(details, record, sourceUrl, state)
    if (!ctx) {
      if (!watchOpened || !record) return
    } else {
    const verdict = classifyRedirect(ctx)
    const logEntry = buildLogEntry(
      {
        sourceUrl: ctx.sourceUrl,
        destUrl: ctx.destUrl,
        transitionType: ctx.transitionType,
        tabId: details.tabId,
        at: ctx.now,
      },
      verdict,
    )
    await appendRedirectLogEntry(logEntry)
    await persistSessionAfterVerdict(
      details.tabId,
      ctx.openerTabId,
      ctx.session,
      verdict,
      ctx.destHost ?? '',
      ctx.now,
      state.redirectProtection.sessionTtlMs,
    )

    if (verdict.action === 'allow') return

    if (verdict.action === 'warn') {
      flagSuspiciousNavigation(details.tabId, `${ctx.destHost ?? ''}|${verdict.classification}`)
      return
    }

    if (verdict.action === 'block') {
      const opener = record?.openerSite ?? ctx.initiatingSite ?? 'unknown'
      const fromHost = ctx.sourceHost ?? ctx.initiatingHost ?? opener
      const toHost = ctx.destHost ?? hostOfHttpUrl(details.url) ?? 'unknown'
      logger.debug('smart redirect interrupt', { tabId: details.tabId, action: verdict.action })
      await chrome.tabs.update(details.tabId, {
        url: blockedUrl({
          opener,
          fromHost,
          toHost,
          target: details.url,
          risk: verdict.risk,
          classification: verdict.classification,
          reason: primaryRedirectReasonLabel(verdict.reasons),
          logId: logEntry.id,
        }),
      })
      await recordProtectionBlock('redirect', ctx.destHost ?? 'unknown')
    }
    return
    }
  }

  if (!watchOpened || !record || !siteOfUrl(details.url)) return

  const legacyGesture = await gestureAt(details.tabId)
  const suspicious = shouldBlockOpenedTabNavigation({
    record,
    url: details.url,
    transitionType: details.transitionType,
    transitionQualifiers: details.transitionQualifiers,
    lastGestureAt: legacyGesture,
    now: Date.now(),
    isTrusted: (url) => isTrustedHost(state.trusted, url),
  })
  if (suspicious) {
    flagSuspiciousNavigation(details.tabId, `${hostOfHttpUrl(details.url) ?? 'unknown'}|opened-tab`)
  }
}

async function forget(tabId: number): Promise<void> {
  const map = await loadOpenedRecords()
  if (map.delete(tabId)) await saveOpenedRecords()
  await clearTabRedirectState(tabId)
  await dropExceptionsForTab(tabId)
}

export function registerOpenedTabGuard(): void {
  if (!chrome.webNavigation?.onCreatedNavigationTarget) return
  const guard = (task: Promise<void>) => task.catch((error) => logger.warn('opened-tab guard failed', error))
  chrome.webNavigation.onCreatedNavigationTarget.addListener((details) => void guard(onCreated(details)))
  chrome.webNavigation.onCommitted.addListener((details) => void guard(onCommitted(details)))
  chrome.tabs.onRemoved.addListener((tabId) => void guard(forget(tabId)))
  chrome.tabs.onReplaced.addListener((added, removed) => {
    void guard(
      (async () => {
        const map = await loadOpenedRecords()
        const record = map.get(removed)
        if (record) {
          map.delete(removed)
          map.set(added, record)
          await saveOpenedRecords()
        }
        await replaceTabRedirectState(removed, added)
      })(),
    )
  })
}

export async function allowOpenedTabSite(tabId: number | undefined, url: string): Promise<void> {
  if (tabId == null) return
  const state = await getProtectionState()
  const host = hostOfHttpUrl(url)
  if (!host) return
  if (state.redirectProtection.enabled) {
    await grantOneUseException(tabId, url)
    return
  }
  const map = await loadOpenedRecords()
  const record = map.get(tabId)
  if (!record) return
  map.set(tabId, allowSite(record, url))
  await saveOpenedRecords()
}

export function recordTabGesture(tabId: number | undefined): void {
  void recordRedirectGesture(tabId)
}
