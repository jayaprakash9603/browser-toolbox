export const DRAW_PAGE_SEE_THROUGH_KEY = 'drawPageSeeThrough'
export const DRAW_PAGE_MOVABLE_TOOLBAR_KEY = 'drawPageMovableToolbar'
export const DRAW_DOTTED_CANVAS_KEY = 'drawDottedCanvas'

/** Recording can always drag/fold. On-page Draw only does when the setting is on. */
export function pageDrawToolbarIsMovable(recording: boolean, movableToolbar: boolean): boolean {
  return recording || movableToolbar
}

export function pageDrawCanvasBackground(
  seeThrough: boolean,
  stored?: string | null,
  dark = false,
  dotted = false,
): string {
  if (seeThrough || dotted) return 'transparent'
  if (stored && stored !== 'transparent') return stored
  return dark ? '#121212' : '#ffffff'
}

/** CSS dots stay off while Excalidraw’s Toggle grid is painting the line grid. */
export function pageDrawShowsDottedCanvas(
  dotted: boolean,
  options: { seeThroughOverlay?: boolean; gridModeEnabled?: boolean } = {},
): boolean {
  return dotted && !options.seeThroughOverlay && !options.gridModeEnabled
}

/** Line grid stays off while Draw is see-through over the website. */
export function pageDrawGridModeEnabled(gridOn: boolean, seeThroughOverlay = false): boolean {
  return gridOn && !seeThroughOverlay
}

function parseCanvasRgb(color: string): { r: number; g: number; b: number } | null {
  const value = color.trim()
  const short = /^#([\da-f]{3})$/i.exec(value)
  if (short) {
    const [r, g, b] = [...short[1]].map((digit) => Number.parseInt(digit + digit, 16))
    return { r, g, b }
  }
  const hex = /^#([\da-f]{6})/i.exec(value)
  if (hex) {
    return {
      r: Number.parseInt(hex[1].slice(0, 2), 16),
      g: Number.parseInt(hex[1].slice(2, 4), 16),
      b: Number.parseInt(hex[1].slice(4, 6), 16),
    }
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(value)
  if (rgb) return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) }
  return null
}

/** Paper behind the dots. Keeps a picked canvas color, or Excaliself cream. */
export function dottedPaperFill(stored?: string | null, dark = false): string {
  if (stored && stored !== 'transparent') return stored
  return dark ? '#191815' : '#f7f4ee'
}

export function dottedInkForPaper(paper: string): string {
  const rgb = parseCanvasRgb(paper)
  if (!rgb) return 'rgb(0 0 0 / 16%)'
  const luminance = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255
  return luminance < 0.45 ? 'rgb(255 255 255 / 18%)' : 'rgb(0 0 0 / 16%)'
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

export async function readDrawDottedCanvas(): Promise<boolean> {
  return readFlag(DRAW_DOTTED_CANVAS_KEY)
}

export async function writeDrawDottedCanvas(dotted: boolean): Promise<void> {
  await chrome.storage.local.set({ [DRAW_DOTTED_CANVAS_KEY]: dotted })
}

export function subscribeDrawDottedCanvas(onChange: (dotted: boolean) => void): () => void {
  return subscribeFlag(DRAW_DOTTED_CANVAS_KEY, onChange)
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
