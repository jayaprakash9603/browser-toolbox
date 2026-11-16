const DRAW_ROUTE = '/tools/design/draw'

export function drawPageUrl(drawingId?: string | null): string {
  const base = chrome.runtime.getURL('draw.html')
  if (!drawingId) return base
  const separator = base.includes('?') ? '&' : '?'
  return `${base}${separator}id=${encodeURIComponent(drawingId)}`
}

export function pageDrawKeyFromUrl(url: string): string {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return `${parsed.origin}${parsed.pathname}`
    }
    return parsed.href
  } catch {
    return url
  }
}

export function pageDrawOverlayUrl(pageKey: string, title?: string | null): string {
  const base = chrome.runtime.getURL('page-draw.html')
  const params = new URLSearchParams()
  params.set('pageKey', pageKey)
  if (title?.trim()) params.set('title', title.trim())
  const separator = base.includes('?') ? '&' : '?'
  return `${base}${separator}${params.toString()}`
}

export function toolboxDrawUrl(drawingId?: string | null): string {
  const base = chrome.runtime.getURL('index.html')
  if (!drawingId) return `${base}#${DRAW_ROUTE}`
  return `${base}#${DRAW_ROUTE}?id=${encodeURIComponent(drawingId)}`
}

export async function openDrawPage(drawingId?: string | null): Promise<void> {
  const url = drawPageUrl(drawingId)
  if (chrome.tabs?.create) {
    await chrome.tabs.create({ url, active: true })
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}
