import type { LinkPreviewSettings } from './types'

export const LINK_PREVIEW_HOST_ID = 'tbx-link-preview-host'
export const LINK_PREVIEW_Z_INDEX = 2147483600
export const LINK_PREVIEW_MENU_ROOT_ID = 'toolbox.link-preview'
export const LINK_PREVIEW_MENU_ID = 'toolbox.link-preview.open'
export const LINK_PREVIEW_HISTORY_LIMIT = 100
/** Pinned previews kept on screen at once. The transient (unpinned) card is separate. */
export const LINK_PREVIEW_MAX_PINNED = 3
/** Metadata cache entries live this long; the cache is in memory only. */
export const LINK_PREVIEW_CACHE_TTL_MS = 10 * 60_000
export const LINK_PREVIEW_CACHE_LIMIT = 100
/** A website that has not fired `load` after this long is shown with the embedding hint. */
export const LINK_PREVIEW_LOAD_TIMEOUT_MS = 10_000

export const LINK_PREVIEW_COMPACT = { width: 720, height: 560 } as const
export const LINK_PREVIEW_SIZE_PRESETS = {
  small: { width: 560, height: 420 },
  medium: { width: 720, height: 560 },
  large: { width: 1000, height: 720 },
  xlarge: { width: 1280, height: 860 },
} as const
export const LINK_PREVIEW_EXPANDED = { width: 1100, height: 760 } as const

export const DEFAULT_LINK_PREVIEW_SETTINGS: LinkPreviewSettings = {
  enabled: false,
  hoverEnabled: true,
  keyboardEnabled: true,
  keyboardShortcut: 'Alt+L',
  contextMenuEnabled: true,
  hoverDelayMs: 500,
  closeDelayMs: 300,
  position: 'auto',
  closeOnPointerLeave: true,
  keepPinnedOpen: true,
  defaultMode: 'compact',
  width: LINK_PREVIEW_COMPACT.width,
  height: LINK_PREVIEW_COMPACT.height,
  sizePreset: 'medium',
  theme: 'system',
  animations: true,
  contentWebsite: true,
  contentLocalHtml: true,
  contentPdf: true,
  contentImage: true,
  contentVideo: true,
  autoDetectContentType: true,
  openUnsupportedInNewTab: true,
  useSessionCookies: true,
  historyEnabled: false,
  layoutVersion: 5,
}

export const LINK_PREVIEW_LIMITS = {
  hoverDelayMs: [100, 2000],
  closeDelayMs: [0, 2000],
  width: [360, 1400],
  height: [300, 1000],
} as const
