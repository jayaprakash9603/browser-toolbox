export const DRAW_PAGE_SEE_THROUGH_KEY = 'drawPageSeeThrough'

export function pageDrawCanvasBackground(
  seeThrough: boolean,
  stored?: string | null,
  dark = false,
): string {
  if (seeThrough) return 'transparent'
  if (stored && stored !== 'transparent') return stored
  return dark ? '#121212' : '#ffffff'
}

export async function readPageDrawSeeThrough(): Promise<boolean> {
  try {
    const stored = await chrome.storage.local.get(DRAW_PAGE_SEE_THROUGH_KEY)
    return stored[DRAW_PAGE_SEE_THROUGH_KEY] === true
  } catch {
    return false
  }
}

export async function writePageDrawSeeThrough(seeThrough: boolean): Promise<void> {
  await chrome.storage.local.set({ [DRAW_PAGE_SEE_THROUGH_KEY]: seeThrough })
}

export function subscribePageDrawSeeThrough(onChange: (seeThrough: boolean) => void): () => void {
  const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
    if (area === 'local' && changes[DRAW_PAGE_SEE_THROUGH_KEY]) {
      onChange(changes[DRAW_PAGE_SEE_THROUGH_KEY].newValue === true)
    }
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}
