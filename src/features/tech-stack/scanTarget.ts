export function normalizeDocumentUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    return `${parsed.origin}${parsed.pathname}${parsed.search}`
  } catch {
    return null
  }
}

export function documentKeyForTab(tab: chrome.tabs.Tab): string | null {
  if (tab.id == null || !tab.url) return null
  const path = normalizeDocumentUrl(tab.url)
  return path ? `${tab.id}:${path}` : null
}