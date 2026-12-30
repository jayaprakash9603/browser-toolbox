export const OUTLINE_WIDTH = { min: 220, max: 560, default: 304 } as const

const STORAGE_KEY = 'mindmap.outlineWidth'

export function clampOutlineWidth(width: number): number {
  return Math.min(OUTLINE_WIDTH.max, Math.max(OUTLINE_WIDTH.min, Math.round(width)))
}

export function readOutlineWidth(): number {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY))
    return Number.isFinite(stored) && stored > 0 ? clampOutlineWidth(stored) : OUTLINE_WIDTH.default
  } catch {
    return OUTLINE_WIDTH.default
  }
}

export function writeOutlineWidth(width: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(width))
  } catch {
    // Storage can be unavailable; the width then simply resets on reload.
  }
}
