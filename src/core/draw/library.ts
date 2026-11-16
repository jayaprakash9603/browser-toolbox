export const DRAW_LIBRARY_CHANNEL = 'one-panel-draw-library'
export const MAX_LIBRARY_CHARS = 5 * 1024 * 1024

const ALLOWED_LIBRARY_URLS = [
  'excalidraw.com',
  'raw.githubusercontent.com/excalidraw/excalidraw-libraries',
]

export interface DrawLibraryItem {
  id: string
  status: 'published' | 'unpublished'
  created: number
  name?: string
  elements: unknown[]
}

export function isLibraryDocument(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  if (record.type === 'excalidrawlib') return true
  if (record.type === 'excalidraw') return false
  return Array.isArray(record.libraryItems) || Array.isArray(record.library)
}

export function isJsonLikeDrawFile(file: { name?: string; type?: string }): boolean {
  const name = file.name?.toLowerCase() ?? ''
  const type = file.type?.toLowerCase() ?? ''
  return (
    name.endsWith('.excalidrawlib') ||
    name.endsWith('.excalidraw') ||
    name.endsWith('.json') ||
    type.includes('json') ||
    type === 'text/plain'
  )
}

function newLibraryId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `lib-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function normalizeLibraryItem(item: unknown): DrawLibraryItem {
  if (Array.isArray(item)) {
    return {
      id: newLibraryId(),
      status: 'published',
      created: Date.now(),
      elements: item,
    }
  }
  if (!item || typeof item !== 'object') {
    throw new Error('Not an Excalidraw library')
  }
  const record = item as Record<string, unknown>
  if (!Array.isArray(record.elements)) {
    throw new Error('Not an Excalidraw library')
  }
  return {
    id: typeof record.id === 'string' && record.id ? record.id : newLibraryId(),
    status: record.status === 'unpublished' ? 'unpublished' : 'published',
    created: typeof record.created === 'number' ? record.created : Date.now(),
    name: typeof record.name === 'string' ? record.name : undefined,
    elements: record.elements,
  }
}

export function parseLibraryDocument(value: unknown): DrawLibraryItem[] {
  if (!isLibraryDocument(value)) throw new Error('Not an Excalidraw library')
  const record = value as Record<string, unknown>
  const raw = record.libraryItems ?? record.library
  if (!Array.isArray(raw)) throw new Error('Not an Excalidraw library')
  return raw.map((item) => normalizeLibraryItem(item))
}

export function parseLibraryJson(text: string): DrawLibraryItem[] {
  if (text.length > MAX_LIBRARY_CHARS) throw new Error('Library is too large')
  return parseLibraryDocument(JSON.parse(text) as unknown)
}

function elementFingerprint(element: unknown): string {
  if (!element || typeof element !== 'object') return ''
  const record = element as Record<string, unknown>
  return `${String(record.id ?? '')}:${String(record.versionNonce ?? '')}`
}

function isUniqueLibraryItem(existing: readonly DrawLibraryItem[], incoming: DrawLibraryItem): boolean {
  return !existing.some((item) => {
    if (item.elements.length !== incoming.elements.length) return false
    return item.elements.every((element, index) => elementFingerprint(element) === elementFingerprint(incoming.elements[index]))
  })
}

function asLibraryItems(value: readonly unknown[]): DrawLibraryItem[] {
  return value.flatMap((item) => {
    try {
      return [normalizeLibraryItem(item)]
    } catch {
      return []
    }
  })
}

export function mergeDrawLibraryItems(
  existing: readonly unknown[],
  incoming: readonly unknown[],
): DrawLibraryItem[] {
  const local = asLibraryItems(existing)
  const added = asLibraryItems(incoming).filter((item) => isUniqueLibraryItem(local, item))
  return [...added, ...local]
}

export function formatLibraryAddedToast(
  count: number,
  messages: { one: string; other: string },
): string {
  if (count === 1) return messages.one
  return messages.other.replaceAll('{count}', String(Math.max(0, count)))
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function isAllowedLibraryUrl(libraryUrl: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(libraryUrl)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:') return false
  return ALLOWED_LIBRARY_URLS.some((allowed) => {
    const allowedUrl = new URL(`https://${allowed.replace(/^https?:\/\//, '')}`)
    const hostOk = new RegExp(`(^|\\.)${escapeRegExp(allowedUrl.hostname)}$`).test(parsed.hostname)
    const basePath = allowedUrl.pathname.replace(/\/+$/, '')
    return hostOk && new RegExp(`^${escapeRegExp(basePath)}(/+|$)`).test(parsed.pathname)
  })
}

export function libraryUrlFromAddHref(href: string): string | null {
  try {
    const url = new URL(href)
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
    const raw = hash.get('addLibrary') || url.searchParams.get('addLibrary')
    return raw ? decodeURIComponent(raw) : null
  } catch {
    return null
  }
}

export function isExtensionLibraryInstallHref(href: string, extensionId: string): boolean {
  try {
    const url = new URL(href)
    return (
      url.protocol === 'chrome-extension:' &&
      url.hostname === extensionId &&
      libraryUrlFromAddHref(href) != null
    )
  } catch {
    return false
  }
}

export function referrerIsOurExtension(referrer: string | null, extensionId: string): boolean {
  if (!referrer) return false
  try {
    const url = new URL(referrer)
    return url.protocol === 'chrome-extension:' && url.hostname === extensionId
  } catch {
    return referrer.includes(extensionId)
  }
}

export function takeAddLibraryUrlFromLocation(
  loc: Pick<Location, 'hash' | 'search' | 'pathname'> = window.location,
  replace?: (url: string) => void,
): string | null {
  const hashParams = new URLSearchParams(loc.hash.replace(/^#/, ''))
  const query = new URLSearchParams(loc.search.startsWith('?') ? loc.search.slice(1) : loc.search)
  const raw = hashParams.get('addLibrary') || query.get('addLibrary')
  if (!raw) return null
  hashParams.delete('addLibrary')
  hashParams.delete('token')
  query.delete('addLibrary')
  const nextHash = hashParams.toString()
  const nextSearch = query.toString()
  replace?.(`${loc.pathname}${nextSearch ? `?${nextSearch}` : ''}${nextHash ? `#${nextHash}` : ''}`)
  return decodeURIComponent(raw)
}

export async function fetchLibraryItems(libraryUrl: string): Promise<DrawLibraryItem[]> {
  if (!isAllowedLibraryUrl(libraryUrl)) throw new Error('Library URL is not allowed')
  const response = await fetch(libraryUrl)
  if (!response.ok) throw new Error('Could not download library')
  return parseLibraryJson(await response.text())
}

export function notifyLibraryChanged(): void {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    const channel = new BroadcastChannel(DRAW_LIBRARY_CHANNEL)
    channel.postMessage({ type: 'library-updated' })
    channel.close()
  } catch {
    // Tests and older runtimes may not expose BroadcastChannel.
  }
}

export function subscribeLibraryChanges(onChange: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => undefined
  try {
    const channel = new BroadcastChannel(DRAW_LIBRARY_CHANNEL)
    channel.onmessage = () => onChange()
    return () => channel.close()
  } catch {
    return () => undefined
  }
}
