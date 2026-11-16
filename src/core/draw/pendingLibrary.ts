export const DRAW_PENDING_LIBRARY_KEY = 'drawPendingLibrary'

export interface PendingDrawLibrary {
  json: string
  sourceUrl?: string
  at: number
  incoming?: number
}

export async function queuePendingLibrary(
  json: string,
  sourceUrl?: string,
  incoming?: number,
): Promise<void> {
  await chrome.storage.local.set({
    [DRAW_PENDING_LIBRARY_KEY]: {
      json,
      sourceUrl,
      at: Date.now(),
      incoming,
    } satisfies PendingDrawLibrary,
  })
}

export async function readPendingLibrary(): Promise<PendingDrawLibrary | null> {
  const stored = await chrome.storage.local.get(DRAW_PENDING_LIBRARY_KEY)
  const payload = stored[DRAW_PENDING_LIBRARY_KEY] as PendingDrawLibrary | undefined
  return payload?.json ? payload : null
}

export async function clearPendingLibrary(): Promise<void> {
  await chrome.storage.local.remove(DRAW_PENDING_LIBRARY_KEY)
}

export function subscribePendingLibrary(onChange: () => void): () => void {
  const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
    if (area === 'local' && changes[DRAW_PENDING_LIBRARY_KEY]) onChange()
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}
