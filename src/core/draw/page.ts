const DRAW_ROUTE = '/tools/design/draw'

export function drawPageUrl(
  drawingId?: string | null,
  options?: { openLibrary?: boolean },
): string {
  const base = chrome.runtime.getURL('draw.html')
  const params = new URLSearchParams()
  if (drawingId) params.set('id', drawingId)
  if (options?.openLibrary) params.set('openLibrary', '1')
  const query = params.toString()
  if (!query) return base
  const separator = base.includes('?') ? '&' : '?'
  return `${base}${separator}${query}`
}

export function withOpenLibraryQuery(href: string): string {
  try {
    const parsed = new URL(href)
    parsed.searchParams.set('openLibrary', '1')
    return parsed.toString()
  } catch {
    if (/[?&]openLibrary=/.test(href)) return href
    return `${href}${href.includes('?') ? '&' : '?'}openLibrary=1`
  }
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

export function pageDrawOverlayUrl(
  pageKey: string,
  title?: string | null,
  options?: { recording?: boolean; seeThrough?: boolean },
): string {
  const base = chrome.runtime.getURL('page-draw.html')
  const params = new URLSearchParams()
  params.set('pageKey', pageKey)
  if (title?.trim()) params.set('title', title.trim())
  if (options?.recording) params.set('recording', '1')
  if (options?.seeThrough || options?.recording) params.set('seeThrough', '1')
  const separator = base.includes('?') ? '&' : '?'
  return `${base}${separator}${params.toString()}`
}

export function toolboxDrawUrl(
  drawingId?: string | null,
  options?: { openLibrary?: boolean },
): string {
  const base = chrome.runtime.getURL('index.html')
  const params = new URLSearchParams()
  if (drawingId) params.set('id', drawingId)
  if (options?.openLibrary) params.set('openLibrary', '1')
  const query = params.toString()
  return `${base}#${DRAW_ROUTE}${query ? `?${query}` : ''}`
}

export async function openDrawPage(drawingId?: string | null): Promise<void> {
  const url = drawPageUrl(drawingId)
  if (chrome.tabs?.create) {
    await chrome.tabs.create({ url, active: true })
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

export async function openDrawForLibrary(): Promise<void> {
  const url = drawPageUrl(undefined, { openLibrary: true })
  const prefix = chrome.runtime.getURL('draw.html')
  if (chrome.tabs?.query && chrome.tabs?.update) {
    let tabs: chrome.tabs.Tab[] = []
    try {
      tabs = await chrome.tabs.query({})
    } catch {
      tabs = []
    }
    const existing = tabs.find((tab) => tab.id != null && (tab.url ?? '').startsWith(prefix))
    if (existing?.id) {
      await chrome.tabs.update(existing.id, {
        url: existing.url ? withOpenLibraryQuery(existing.url) : url,
        active: true,
      })
      return
    }
  }
  if (chrome.tabs?.create) {
    await chrome.tabs.create({ url, active: true })
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}
