import { STORAGE_KEYS } from '@/core/constants'
import { requestAllSitesAccess } from '@/core/permissions/siteAccess'
import {
  DEFAULT_CONTEXT_MENU_VISIBILITY,
  resolveContextMenuVisibility,
  type ContextMenuVisibility,
} from '@/core/settings/contextMenuVisibility'
import { get, set } from '@/core/storage'
import { DEFAULT_PALETTE, isPaletteId, type PaletteId } from '@/shared/lib/theme/palettes'

export type ThemeMode = 'light' | 'dark' | 'system'
export type Density = 'compact' | 'comfortable'

export interface Settings {
  theme: ThemeMode
  palette: PaletteId
  density: Density
  clipboardHistoryEnabled: boolean
  /** Also record copies made on web pages, which needs a script on every site. */
  clipboardCaptureFromPages: boolean
  clipboardHistoryLimit: number
  clipboardRetentionDays: number
  contextMenu: ContextMenuVisibility
  /**
   * When true, the global app header (search, protection, settings) stays on every tool.
   * Off by default so tools keep the extra vertical space and expose search next to About.
   */
  showToolAppHeader: boolean
  /** User preference that shortens motion even when the OS does not request it. */
  reduceMotion: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  palette: DEFAULT_PALETTE,
  density: 'comfortable',
  clipboardHistoryEnabled: true,
  clipboardCaptureFromPages: true,
  clipboardHistoryLimit: 100,
  clipboardRetentionDays: 0,
  contextMenu: DEFAULT_CONTEXT_MENU_VISIBILITY,
  showToolAppHeader: false,
  reduceMotion: false,
}

export function isPageClipboardCaptureOn(settings: Partial<Settings> | undefined): boolean {
  const merged = { ...DEFAULT_SETTINGS, ...settings }
  return merged.clipboardHistoryEnabled && merged.clipboardCaptureFromPages
}

export async function getSettings(): Promise<Settings> {
  const stored = await get<Partial<Settings>>(STORAGE_KEYS.settings)
  const merged = { ...DEFAULT_SETTINGS, ...stored }
  if (!isPaletteId(merged.palette)) merged.palette = DEFAULT_PALETTE
  if (
    merged.clipboardHistoryEnabled &&
    stored &&
    !('clipboardCaptureFromPages' in stored)
  ) {
    merged.clipboardCaptureFromPages = true
  }
  merged.contextMenu = resolveContextMenuVisibility(merged)
  merged.showToolAppHeader = merged.showToolAppHeader === true
  merged.reduceMotion = merged.reduceMotion === true
  return merged
}

export const SETTINGS_LOCAL_UPDATE_EVENT = 'browser-toolbox:settings-local'

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings()
  const next: Settings = {
    ...current,
    ...patch,
    contextMenu: patch.contextMenu
      ? { ...current.contextMenu, ...patch.contextMenu }
      : current.contextMenu,
  }
  const captureTurningOn = isPageClipboardCaptureOn(next) && !isPageClipboardCaptureOn(current)
  if (captureTurningOn && !(await requestAllSitesAccess())) return current
  await set(STORAGE_KEYS.settings, next)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SETTINGS_LOCAL_UPDATE_EVENT, { detail: next }))
  }
  return next
}

export async function resetSettings(): Promise<Settings> {
  await set(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SETTINGS_LOCAL_UPDATE_EVENT, { detail: DEFAULT_SETTINGS }))
  }
  return DEFAULT_SETTINGS
}
