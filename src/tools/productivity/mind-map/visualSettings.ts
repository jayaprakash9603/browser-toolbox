/**
 * Visual preferences for the canvas. These are per-device view settings, not map data, so they live
 * in localStorage and never change the saved document.
 */

export const CANVAS_BACKGROUNDS = ['minimal', 'grid', 'dots'] as const
export type CanvasBackground = (typeof CANVAS_BACKGROUNDS)[number]

export const MOTION_MODES = ['full', 'minimal', 'off'] as const
export type MotionMode = (typeof MOTION_MODES)[number]

export interface VisualSettings {
  background: CanvasBackground
  motion: MotionMode
}

export const VISUAL_SETTINGS_KEY = 'mindmap.visualSettings'

export const DEFAULT_VISUAL_SETTINGS: VisualSettings = { background: 'dots', motion: 'full' }

/** Accepts only known values; anything else falls back to the default for that field. */
export function parseVisualSettings(raw: unknown): VisualSettings {
  const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const background = (CANVAS_BACKGROUNDS as readonly unknown[]).includes(record.background)
    ? (record.background as CanvasBackground)
    : DEFAULT_VISUAL_SETTINGS.background
  const motion = (MOTION_MODES as readonly unknown[]).includes(record.motion)
    ? (record.motion as MotionMode)
    : DEFAULT_VISUAL_SETTINGS.motion
  return { background, motion }
}

export function loadVisualSettings(storage: Storage | undefined = safeStorage()): VisualSettings {
  if (!storage) return { ...DEFAULT_VISUAL_SETTINGS }
  try {
    const text = storage.getItem(VISUAL_SETTINGS_KEY)
    return parseVisualSettings(text ? JSON.parse(text) : null)
  } catch {
    return { ...DEFAULT_VISUAL_SETTINGS }
  }
}

export function saveVisualSettings(
  settings: VisualSettings,
  storage: Storage | undefined = safeStorage(),
): void {
  if (!storage) return
  try {
    storage.setItem(VISUAL_SETTINGS_KEY, JSON.stringify(parseVisualSettings(settings)))
  } catch {
    // Storage can be full or disabled; the setting still applies for this session.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}
