export const DRAW_PAGE_SEE_THROUGH_KEY = 'drawPageSeeThrough'
export const DRAW_PAGE_MOVABLE_TOOLBAR_KEY = 'drawPageMovableToolbar'

/** Recording can always drag/fold. On-page Draw only does when the setting is on. */
export function pageDrawToolbarIsMovable(recording: boolean, movableToolbar: boolean): boolean {
  return recording || movableToolbar
}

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
  return readFlag(DRAW_PAGE_SEE_THROUGH_KEY)
}

export async function writePageDrawSeeThrough(seeThrough: boolean): Promise<void> {
  await chrome.storage.local.set({ [DRAW_PAGE_SEE_THROUGH_KEY]: seeThrough })
}

export function subscribePageDrawSeeThrough(onChange: (seeThrough: boolean) => void): () => void {
  return subscribeFlag(DRAW_PAGE_SEE_THROUGH_KEY, onChange)
}

export async function readPageDrawMovableToolbar(): Promise<boolean> {
  return readFlag(DRAW_PAGE_MOVABLE_TOOLBAR_KEY)
}

export async function writePageDrawMovableToolbar(movable: boolean): Promise<void> {
  await chrome.storage.local.set({ [DRAW_PAGE_MOVABLE_TOOLBAR_KEY]: movable })
}

export function subscribePageDrawMovableToolbar(onChange: (movable: boolean) => void): () => void {
  return subscribeFlag(DRAW_PAGE_MOVABLE_TOOLBAR_KEY, onChange)
}

async function readFlag(key: string): Promise<boolean> {
  try {
    const stored = await chrome.storage.local.get(key)
    return stored[key] === true
  } catch {
    return false
  }
}

function subscribeFlag(key: string, onChange: (value: boolean) => void): () => void {
  const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
    if (area === 'local' && changes[key]) {
      onChange(changes[key].newValue === true)
    }
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}
