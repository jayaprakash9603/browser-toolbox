import { DEFAULT_WEB_NOTES_SETTINGS, HIGHLIGHT_COLORS, WEB_NOTES_SIDEBAR_MAX, WEB_NOTES_SIDEBAR_MIN, WEB_NOTES_STORAGE_VERSION } from './constants'
import { initialsFromName } from './id'
import type { UrlMatchingMode, WebNoteAuthor, WebNoteFilter, WebNoteSettings } from './types'

const FILTERS: WebNoteFilter[] = ['all', 'open', 'resolved', 'pinned', 'notes', 'comments']
const MODES: UrlMatchingMode[] = ['exact', 'normalized', 'domain']

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function normalizeWebNoteSettings(raw: unknown): WebNoteSettings {
  const value = raw && typeof raw === 'object' ? (raw as Partial<WebNoteSettings>) : {}
  const highlight =
    HIGHLIGHT_COLORS.some((color) => color.value === value.highlightColor)
      ? value.highlightColor
      : DEFAULT_WEB_NOTES_SETTINGS.highlightColor
  const filter = FILTERS.includes(value.lastFilter as WebNoteFilter)
    ? (value.lastFilter as WebNoteFilter)
    : DEFAULT_WEB_NOTES_SETTINGS.lastFilter
  const mode = MODES.includes(value.urlMatchingMode as UrlMatchingMode)
    ? (value.urlMatchingMode as UrlMatchingMode)
    : DEFAULT_WEB_NOTES_SETTINGS.urlMatchingMode
  return {
    ...DEFAULT_WEB_NOTES_SETTINGS,
    ...value,
    highlightColor: highlight ?? DEFAULT_WEB_NOTES_SETTINGS.highlightColor,
    lastFilter: filter,
    urlMatchingMode: mode,
    sidebarWidth: clamp(Number(value.sidebarWidth) || DEFAULT_WEB_NOTES_SETTINGS.sidebarWidth, WEB_NOTES_SIDEBAR_MIN, WEB_NOTES_SIDEBAR_MAX),
    highlightOpacity: clamp(Number(value.highlightOpacity) || DEFAULT_WEB_NOTES_SETTINGS.highlightOpacity, 0.2, 1),
    excludedDomains: Array.isArray(value.excludedDomains)
      ? value.excludedDomains.map((item) => String(item).trim()).filter(Boolean)
      : [],
    authorName: (value.authorName ?? DEFAULT_WEB_NOTES_SETTINGS.authorName).trim() || 'You',
    inPageCommentsVisible: value.inPageCommentsVisible == null
      ? DEFAULT_WEB_NOTES_SETTINGS.inPageCommentsVisible
      : Boolean(value.inPageCommentsVisible),
    storageVersion: WEB_NOTES_STORAGE_VERSION,
  }
}

export function authorFromSettings(settings: WebNoteSettings): WebNoteAuthor {
  const name = settings.authorName.trim() || 'You'
  return {
    id: 'local',
    name,
    initials: initialsFromName(name),
  }
}

export function isFeatureActive(settings: WebNoteSettings, incognito = false): boolean {
  if (!settings.enabled) return false
  if (incognito && settings.disableOnIncognito) return false
  return true
}

export function selectionToolbarAllowed(
  settings: Pick<WebNoteSettings, 'enabled' | 'inPageCommentsVisible' | 'selectionToolbarEnabled' | 'textCommentsEnabled'>,
): boolean {
  return (
    settings.enabled &&
    settings.inPageCommentsVisible &&
    settings.selectionToolbarEnabled &&
    settings.textCommentsEnabled
  )
}
