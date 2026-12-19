import { STORAGE_KEYS } from '@/core/constants'
import { get, set } from '@/core/storage/storageService'

import {
  DEFAULT_LINK_PREVIEW_SETTINGS,
  LINK_PREVIEW_HISTORY_LIMIT,
  LINK_PREVIEW_LIMITS,
} from './constants'
import type {
  LinkPreviewHistoryEntry,
  LinkPreviewKind,
  LinkPreviewMode,
  LinkPreviewPosition,
  LinkPreviewSettings,
  LinkPreviewSizePreset,
  LinkPreviewTheme,
} from './types'

const POSITIONS: LinkPreviewPosition[] = ['auto', 'above', 'below', 'left', 'right']
const THEMES: LinkPreviewTheme[] = ['system', 'light', 'dark']
const MODES: LinkPreviewMode[] = ['compact', 'expanded']
const SIZE_PRESETS: LinkPreviewSizePreset[] = ['small', 'medium', 'large', 'xlarge', 'custom']

const SHORTCUT_PATTERN = /^(?:(?:Ctrl|Alt|Shift|Meta)\+)*[A-Za-z0-9]$/

function clampNumber(
  value: unknown,
  [min, max]: readonly [number, number],
  fallback: number,
): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.round(num)))
}

function pickOne<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/** Accepts anything persisted (older or partial objects) and returns a complete, clamped settings object. */
export function normalizeLinkPreviewSettings(raw: unknown): LinkPreviewSettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<
    Record<keyof LinkPreviewSettings, unknown>
  >
  const d = DEFAULT_LINK_PREVIEW_SETTINGS
  const storedVersion = Number(value.layoutVersion) || 0
  const shortcut = typeof value.keyboardShortcut === 'string' ? value.keyboardShortcut.trim() : ''
  return {
    enabled: bool(value.enabled, d.enabled),
    hoverEnabled: bool(value.hoverEnabled, d.hoverEnabled),
    keyboardEnabled: bool(value.keyboardEnabled, d.keyboardEnabled),
    // Alt+P belongs to Picture-in-Picture, so saves from before layoutVersion 3 move the link shortcut to Alt+L.
    keyboardShortcut:
      storedVersion < 3 && shortcut === 'Alt+P'
        ? d.keyboardShortcut
        : SHORTCUT_PATTERN.test(shortcut)
          ? shortcut
          : d.keyboardShortcut,
    contextMenuEnabled: bool(value.contextMenuEnabled, d.contextMenuEnabled),
    hoverDelayMs: clampNumber(value.hoverDelayMs, LINK_PREVIEW_LIMITS.hoverDelayMs, d.hoverDelayMs),
    closeDelayMs: clampNumber(value.closeDelayMs, LINK_PREVIEW_LIMITS.closeDelayMs, d.closeDelayMs),
    position: pickOne(value.position, POSITIONS, d.position),
    closeOnPointerLeave: bool(value.closeOnPointerLeave, d.closeOnPointerLeave),
    keepPinnedOpen: bool(value.keepPinnedOpen, d.keepPinnedOpen),
    defaultMode: pickOne(value.defaultMode, MODES, d.defaultMode),
    // Saves from before layoutVersion 4 carry sizes that could run past the window; move them to the current default.
    width:
      storedVersion >= 4 ? clampNumber(value.width, LINK_PREVIEW_LIMITS.width, d.width) : d.width,
    height:
      storedVersion >= 4
        ? clampNumber(value.height, LINK_PREVIEW_LIMITS.height, d.height)
        : d.height,
    sizePreset: pickOne(value.sizePreset, SIZE_PRESETS, d.sizePreset),
    layoutVersion: d.layoutVersion,
    theme: pickOne(value.theme, THEMES, d.theme),
    animations: bool(value.animations, d.animations),
    contentWebsite: bool(value.contentWebsite, d.contentWebsite),
    contentLocalHtml: bool(value.contentLocalHtml, d.contentLocalHtml),
    contentPdf: bool(value.contentPdf, d.contentPdf),
    contentImage: bool(value.contentImage, d.contentImage),
    contentVideo: bool(value.contentVideo, d.contentVideo),
    autoDetectContentType: bool(value.autoDetectContentType, d.autoDetectContentType),
    openUnsupportedInNewTab: bool(value.openUnsupportedInNewTab, d.openUnsupportedInNewTab),
    // Session reuse became the default in layout version 5 so existing preview settings are
    // migrated to authenticated page loading instead of retaining the old false default.
    useSessionCookies:
      storedVersion >= 5 ? bool(value.useSessionCookies, d.useSessionCookies) : d.useSessionCookies,
    historyEnabled: bool(value.historyEnabled, d.historyEnabled),
  }
}

export async function loadLinkPreviewSettings(): Promise<LinkPreviewSettings> {
  return normalizeLinkPreviewSettings(await get<unknown>(STORAGE_KEYS.linkPreview))
}

export async function updateLinkPreviewSettings(
  patch: Partial<LinkPreviewSettings>,
): Promise<LinkPreviewSettings> {
  const next = normalizeLinkPreviewSettings({ ...(await loadLinkPreviewSettings()), ...patch })
  await set(STORAGE_KEYS.linkPreview, next)
  return next
}

/** Whether a previewed `kind` may render given the content switches. */
export function isKindEnabled(settings: LinkPreviewSettings, kind: LinkPreviewKind): boolean {
  switch (kind) {
    case 'website':
      return settings.contentWebsite
    case 'local-html':
      return settings.contentLocalHtml
    case 'pdf':
      return settings.contentPdf
    case 'image':
      return settings.contentImage
    case 'video':
      return settings.contentVideo
    default:
      return false
  }
}

export async function loadLinkPreviewHistory(): Promise<LinkPreviewHistoryEntry[]> {
  const list = await get<LinkPreviewHistoryEntry[]>(STORAGE_KEYS.linkPreviewHistory)
  return Array.isArray(list) ? list : []
}

/** Pure: most-recent-first, deduplicated by URL, capped. */
export function appendHistoryEntry(
  list: LinkPreviewHistoryEntry[],
  entry: LinkPreviewHistoryEntry,
): LinkPreviewHistoryEntry[] {
  return [entry, ...list.filter((item) => item.url !== entry.url)].slice(
    0,
    LINK_PREVIEW_HISTORY_LIMIT,
  )
}

export function removeHistoryEntry(
  list: LinkPreviewHistoryEntry[],
  url: string,
): LinkPreviewHistoryEntry[] {
  return list.filter((item) => item.url !== url)
}

export function searchHistory(
  list: LinkPreviewHistoryEntry[],
  query: string,
): LinkPreviewHistoryEntry[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return list
  return list.filter(
    (item) => item.url.toLowerCase().includes(needle) || item.title.toLowerCase().includes(needle),
  )
}

/** Writes history only when the user opted in; otherwise nothing is retained. */
export async function recordLinkPreviewHistory(
  settings: LinkPreviewSettings,
  entry: LinkPreviewHistoryEntry,
): Promise<void> {
  if (!settings.historyEnabled) return
  const current = await loadLinkPreviewHistory()
  await set(STORAGE_KEYS.linkPreviewHistory, appendHistoryEntry(current, entry))
}

export async function clearLinkPreviewHistory(): Promise<void> {
  await set(STORAGE_KEYS.linkPreviewHistory, [])
}
