import type { ApplicationSessionState } from './types'

/** Per-tab session map. chrome.storage.session is process-wide, so the key must be the tab id. */
export const CHAIN_SESSION_STORAGE_KEY = 'job_detector_tab_sessions_v2'

export type TabSessionMap = Record<string, ApplicationSessionState>

export function readTabSession(map: TabSessionMap, tabId: number): ApplicationSessionState | null {
  if (!Number.isFinite(tabId) || tabId < 0) return null
  const stored = map[String(tabId)]
  if (!stored || typeof stored.sessionId !== 'string' || !stored.job) return null
  return stored
}

export function writeTabSession(
  map: TabSessionMap,
  tabId: number,
  session: ApplicationSessionState,
): TabSessionMap {
  if (!Number.isFinite(tabId) || tabId < 0) return map
  return { ...map, [String(tabId)]: { ...session, tabId } }
}

export function removeTabSession(map: TabSessionMap, tabId: number): TabSessionMap {
  if (!Number.isFinite(tabId) || tabId < 0) return map
  if (!(String(tabId) in map)) return map
  const next = { ...map }
  delete next[String(tabId)]
  return next
}

async function loadMap(): Promise<TabSessionMap> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return {}
  const stored = await chrome.storage.session.get(CHAIN_SESSION_STORAGE_KEY).catch(() => ({}))
  const raw = (stored as Record<string, unknown>)[CHAIN_SESSION_STORAGE_KEY]
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return raw as TabSessionMap
}

async function saveMap(map: TabSessionMap): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return
  await chrome.storage.session.set({ [CHAIN_SESSION_STORAGE_KEY]: map }).catch(() => undefined)
}

/** Restore only this tab's session. Never another tab, even on the same host. */
export async function loadPersistedSession(
  _incoming: unknown,
  tabId: number | null | undefined,
): Promise<ApplicationSessionState | null> {
  if (tabId == null) return null
  const map = await loadMap()
  return readTabSession(map, tabId)
}

export async function persistSession(
  session: ApplicationSessionState,
  tabId?: number | null,
): Promise<void> {
  const id = tabId ?? session.tabId
  if (id == null) return
  const map = await loadMap()
  await saveMap(writeTabSession(map, id, session))
}

export async function clearPersistedSession(tabId?: number | null): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return
  if (tabId == null) {
    await chrome.storage.session.remove(CHAIN_SESSION_STORAGE_KEY).catch(() => undefined)
    return
  }
  const map = await loadMap()
  await saveMap(removeTabSession(map, tabId))
}
