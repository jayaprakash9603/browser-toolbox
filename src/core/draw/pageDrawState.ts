const SESSION_KEY = 'pageDrawByTab'

function tabMap(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object') return {}
  return raw as Record<string, boolean>
}

export async function readPageDrawTab(tabId: number): Promise<boolean> {
  const stored = await chrome.storage.session.get(SESSION_KEY)
  return Boolean(tabMap(stored[SESSION_KEY])[String(tabId)])
}

export async function writePageDrawTab(tabId: number, enabled: boolean): Promise<void> {
  const stored = await chrome.storage.session.get(SESSION_KEY)
  const next = { ...tabMap(stored[SESSION_KEY]), [String(tabId)]: enabled }
  await chrome.storage.session.set({ [SESSION_KEY]: next })
}

export async function clearPageDrawTab(tabId: number): Promise<void> {
  const stored = await chrome.storage.session.get(SESSION_KEY)
  const next = { ...tabMap(stored[SESSION_KEY]) }
  delete next[String(tabId)]
  await chrome.storage.session.set({ [SESSION_KEY]: next })
}

export const PAGE_DRAW_SESSION_KEY = SESSION_KEY
