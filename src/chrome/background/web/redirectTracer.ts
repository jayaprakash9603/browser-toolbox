import { STORAGE_KEYS } from '@/core/constants'
import { registerMessageHandler } from '@/core/messaging'
import { createLogger } from '@/core/logging'

import type { RedirectHop } from '@/core/web/redirectTrace'

const logger = createLogger('redirect-tracer')

export type RedirectTrace = {
  tabId: number
  hops: RedirectHop[]
}

type TraceStore = Record<string, RedirectTrace>
type ActiveStore = Record<string, number>

const SESSION_FLUSH_MS = 500
const ACTIVE_LEASE_MS = 7_000
const store: TraceStore = {}
const active: ActiveStore = {}
let sessionFlushTimer: ReturnType<typeof setTimeout> | null = null
let activeFlushTimer: ReturnType<typeof setTimeout> | null = null
let loaded = false
let activeLoaded = false
let sessionLoad: Promise<void> | null = null
let activeLoad: Promise<void> | null = null

function tabKey(tabId: number): string {
  return String(tabId)
}

function scheduleSessionPersist(): void {
  if (sessionFlushTimer) return
  sessionFlushTimer = setTimeout(() => {
    sessionFlushTimer = null
    void chrome.storage.session.set({ [STORAGE_KEYS.redirectTraceSession]: store })
  }, SESSION_FLUSH_MS)
}

function scheduleActivePersist(): void {
  if (activeFlushTimer) return
  activeFlushTimer = setTimeout(() => {
    activeFlushTimer = null
    void chrome.storage.session.set({ [STORAGE_KEYS.redirectTraceActive]: active })
  }, SESSION_FLUSH_MS)
}

async function ensureLoaded(): Promise<void> {
  if (loaded) return
  if (sessionLoad) return sessionLoad
  sessionLoad = (async () => {
    const session = await chrome.storage.session.get(STORAGE_KEYS.redirectTraceSession)
    const stored = session[STORAGE_KEYS.redirectTraceSession] as TraceStore | undefined
    if (stored) Object.assign(store, stored)
    loaded = true
  })().finally(() => {
    sessionLoad = null
  })
  return sessionLoad
}

async function ensureActiveLoaded(): Promise<void> {
  if (activeLoaded) return
  if (activeLoad) return activeLoad
  activeLoad = (async () => {
    const session = await chrome.storage.session.get(STORAGE_KEYS.redirectTraceActive)
    const stored = session[STORAGE_KEYS.redirectTraceActive] as ActiveStore | undefined
    if (stored) Object.assign(active, stored)
    activeLoaded = true
  })().finally(() => {
    activeLoad = null
  })
  return activeLoad
}

function activeForTab(tabId: number): boolean {
  const key = tabKey(tabId)
  const expiresAt = active[key] ?? 0
  if (expiresAt > Date.now()) return true
  if (key in active) {
    delete active[key]
    scheduleActivePersist()
  }
  return false
}

async function touchTab(tabId: number): Promise<void> {
  await ensureActiveLoaded()
  active[tabKey(tabId)] = Date.now() + ACTIVE_LEASE_MS
  scheduleActivePersist()
}

async function stopTab(tabId: number): Promise<void> {
  await ensureActiveLoaded()
  if (delete active[tabKey(tabId)]) scheduleActivePersist()
}

function appendHop(tabId: number, hop: RedirectHop): void {
  void Promise.all([ensureLoaded(), ensureActiveLoaded()]).then(() => {
    if (!activeForTab(tabId)) return
    const key = tabKey(tabId)
    const current = store[key] ?? { tabId, hops: [] }
    const last = current.hops[current.hops.length - 1]
    if (last?.url === hop.url) return
    current.hops.push(hop)
    if (current.hops.length > 40) current.hops.shift()
    store[key] = current
    scheduleSessionPersist()
  }).catch((error) => logger.warn('trace load failed', error))
}

export function registerRedirectTracer(): void {
  chrome.webNavigation.onCommitted.addListener((details) => {
    if (details.frameId !== 0) return
    appendHop(details.tabId, { url: details.url, at: Date.now() })
  })

  chrome.webNavigation.onBeforeNavigate.addListener((details) => {
    if (details.frameId !== 0) return
    appendHop(details.tabId, { url: details.url, at: Date.now() })
  })

  chrome.webNavigation.onErrorOccurred.addListener((details) => {
    if (details.frameId !== 0) return
    appendHop(details.tabId, { url: details.url, statusCode: 0, at: Date.now() })
  })

  chrome.tabs.onRemoved.addListener((tabId) => {
    void Promise.all([ensureLoaded(), ensureActiveLoaded()]).then(() => {
      delete store[tabKey(tabId)]
      delete active[tabKey(tabId)]
      scheduleSessionPersist()
      scheduleActivePersist()
    })
  })

  registerMessageHandler('REDIRECT_TRACE_START', async (message, sender) => {
    if (message.type !== 'REDIRECT_TRACE_START') return null
    const tabId = message.tabId ?? sender.tab?.id
    if (tabId == null) return { active: false }
    await touchTab(tabId)
    return { active: true }
  })

  registerMessageHandler('REDIRECT_TRACE_STOP', async (message, sender) => {
    if (message.type !== 'REDIRECT_TRACE_STOP') return null
    const tabId = message.tabId ?? sender.tab?.id
    if (tabId == null) return { active: false }
    await stopTab(tabId)
    return { active: false }
  })

  registerMessageHandler('REDIRECT_TRACE_GET', async (message, sender) => {
    if (message.type !== 'REDIRECT_TRACE_GET') return null
    const tabId = message.tabId ?? sender.tab?.id
    if (tabId == null) return { hops: [] as RedirectHop[] }
    await touchTab(tabId)
    await ensureLoaded()
    return store[tabKey(tabId)]?.hops ?? []
  })

  registerMessageHandler('REDIRECT_TRACE_CLEAR', async (message, sender) => {
    if (message.type !== 'REDIRECT_TRACE_CLEAR') return null
    const tabId = message.tabId ?? sender.tab?.id
    if (tabId == null) return { cleared: false }
    await ensureLoaded()
    delete store[tabKey(tabId)]
    scheduleSessionPersist()
    return { cleared: true }
  })

  logger.debug('registered')
}
