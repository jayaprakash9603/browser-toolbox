const DRAW_ROUTE = '/tools/design/draw'

export function drawPageUrl(drawingId?: string | null): string {
  const base = chrome.runtime.getURL('draw.html')
  if (!drawingId) return base
  const separator = base.includes('?') ? '&' : '?'
  return `${base}${separator}id=${encodeURIComponent(drawingId)}`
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
