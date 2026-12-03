import type { WebNoteSettings } from './types'

export const WEB_NOTES_SETTINGS_KEY = 'toolbox.webNotes.settings'
export const WEB_NOTES_INDEX_KEY = 'toolbox.webNotes.index'
export const WEB_NOTES_PAGE_PREFIX = 'toolbox.webNotes.page.'
export const WEB_NOTES_STORAGE_VERSION = 1
export const WEB_NOTES_HOST_ID = 'one-panel-web-notes-host'
export const WEB_NOTES_FRAME_CHIP_ID = 'one-panel-web-notes-frame-chip'
export const WEB_NOTES_HIT_PAD_ATTR = 'data-wn-hit'
export const WEB_NOTES_Z_INDEX = 2147483644
export const WEB_NOTES_UNDO_MS = 8000
export const WEB_NOTES_MIN_SELECTION = 1
export const WEB_NOTES_MAX_SELECTION = 5000
export const WEB_NOTES_SIDEBAR_MIN = 260
export const WEB_NOTES_SIDEBAR_MAX = 440
export const WEB_NOTES_CONFIDENCE_HIGH = 0.9
export const WEB_NOTES_CONFIDENCE_MEDIUM = 0.7
export const WEB_NOTES_MESSAGE_SOURCE = 'one-panel-web-notes'
export const WEB_NOTES_HOST_SOURCE = 'one-panel-web-notes-host'

export const DEFAULT_TAGS = ['Important', 'Research', 'Follow-up', 'Bug', 'Reference', 'Personal'] as const

export const HIGHLIGHT_COLORS = [
  { id: 'blue', value: '#DCEBFF', label: 'Blue' },
  { id: 'amber', value: '#FFF4CE', label: 'Amber' },
  { id: 'purple', value: '#F3EAFF', label: 'Purple' },
  { id: 'green', value: '#E8F3EA', label: 'Green' },
] as const

export const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_reader',
  'fbclid',
  'gclid',
  'gclsrc',
  'dclid',
  'msclkid',
  'mc_eid',
  'mc_cid',
  '_ga',
  '_gl',
  '_hsenc',
  '_hsmi',
  'igshid',
  'twclid',
  'li_fat_id',
  'yclid',
  'wickedid',
  'rdt_cid',
  'ref',
  'ref_src',
  'ref_url',
])

export const DEFAULT_WEB_NOTES_SETTINGS: WebNoteSettings = {
  enabled: true,
  textCommentsEnabled: true,
  locationNotesEnabled: true,
  contextMenuEnabled: true,
  selectionToolbarEnabled: true,
  floatingSidebarEnabled: true,
  autoRestore: true,
  rememberSidebar: true,
  sidebarVisible: true,
  sidebarCollapsed: false,
  urlMatchingMode: 'normalized',
  sidebarWidth: 280,
  highlightColor: '#DCEBFF',
  highlightOpacity: 0.85,
  markerStyle: 'number',
  showCommentCount: true,
  showAuthorAvatar: true,
  showResolved: true,
  showLocationMarkers: true,
  hideResolvedHighlights: false,
  cardDensity: 'compact',
  hoverPreviews: true,
  inPageCommentsVisible: false,
  autoSaveDrafts: true,
  confirmDelete: true,
  autoScroll: true,
  highlightActive: true,
  restoreLastFilter: true,
  lastFilter: 'all',
  lastSearch: '',
  keyboardShortcutsEnabled: true,
  excludedDomains: [],
  disableOnIncognito: true,
  authorName: 'You',
  storageVersion: WEB_NOTES_STORAGE_VERSION,
}

export function pageStorageKey(pageId: string): string {
  return `${WEB_NOTES_PAGE_PREFIX}${pageId}`
}
