export const WEB_NOTES_ROUTE = '/tools/productivity/web-notes'
export const WEB_NOTES_TOOL_ID = 'productivity.web-notes'

export type WebNoteType = 'text' | 'location' | 'general'
export type WebNoteStatus = 'open' | 'resolved'
export type UrlMatchingMode = 'exact' | 'normalized' | 'domain'
export type WebNoteFilter = 'all' | 'open' | 'resolved' | 'pinned' | 'notes' | 'comments'
export type CardDensity = 'compact' | 'comfortable'
export type MarkerStyle = 'number' | 'dot'

export interface WebNoteAuthor {
  id: string
  name: string
  initials: string
}

export interface WebNoteReply {
  id: string
  content: string
  author: WebNoteAuthor
  createdAt: number
  updatedAt: number
}

export interface WebNoteAnchor {
  type: 'text' | 'location'
  exactText?: string
  prefix?: string
  suffix?: string
  startOffset?: number
  endOffset?: number
  selector?: string
  xpath?: string
  elementTag?: string
  documentX?: number
  documentY?: number
  pageFingerprint?: string
  confidence?: number
  frameUrl?: string
  frameSrc?: string
}

export interface WebNoteComment {
  id: string
  pageId: string
  type: WebNoteType
  content: string
  selectedText?: string
  anchor?: WebNoteAnchor
  author: WebNoteAuthor
  createdAt: number
  updatedAt: number
  status: WebNoteStatus
  isPinned: boolean
  tags: string[]
  replies: WebNoteReply[]
  isDeleted: boolean
  deletedAt?: number
  needsReattach: boolean
  color?: string
  checklist?: WebNoteChecklistItem[]
  version: number
}

export interface WebNoteChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface WebNotePage {
  id: string
  normalizedUrl: string
  originalUrl: string
  origin: string
  hostname: string
  pathname: string
  title: string
  fingerprint?: string
  createdAt: number
  updatedAt: number
  scope: 'page' | 'domain'
}

export interface WebNoteSettings {
  enabled: boolean
  textCommentsEnabled: boolean
  locationNotesEnabled: boolean
  contextMenuEnabled: boolean
  selectionToolbarEnabled: boolean
  floatingSidebarEnabled: boolean
  autoRestore: boolean
  rememberSidebar: boolean
  sidebarVisible: boolean
  sidebarCollapsed: boolean
  urlMatchingMode: UrlMatchingMode
  sidebarWidth: number
  highlightColor: string
  highlightOpacity: number
  markerStyle: MarkerStyle
  showCommentCount: boolean
  showAuthorAvatar: boolean
  showResolved: boolean
  showLocationMarkers: boolean
  hideResolvedHighlights: boolean
  cardDensity: CardDensity
  hoverPreviews: boolean
  inPageCommentsVisible: boolean
  autoSaveDrafts: boolean
  confirmDelete: boolean
  autoScroll: boolean
  highlightActive: boolean
  restoreLastFilter: boolean
  lastFilter: WebNoteFilter
  lastSearch: string
  keyboardShortcutsEnabled: boolean
  excludedDomains: string[]
  disableOnIncognito: boolean
  authorName: string
  storageVersion: number
}

export interface WebNoteIndex {
  pages: Record<string, WebNotePage>
}

export interface WebNotePageRecord {
  page: WebNotePage
  comments: WebNoteComment[]
}

export interface WebNoteSummary {
  total: number
  open: number
  resolved: number
  pinned: number
  notes: number
  comments: number
  needsReattach: number
}

export interface WebNoteExportPayload {
  version: 1
  exportedAt: number
  settings?: Partial<WebNoteSettings>
  pages: WebNotePageRecord[]
}

export type WebNoteIntent =
  | 'boot'
  | 'toggle'
  | 'open'
  | 'collapse'
  | 'close'
  | 'add-comment'
  | 'add-note'
  | 'view'
  | 'settings'

export interface WebNoteHitRect {
  x: number
  y: number
  w: number
  h: number
}

export interface TextQuoteMatch {
  start: number
  end: number
  confidence: number
  ambiguous: boolean
}

export interface ResolvedAnchor {
  commentId: string
  confidence: number
  needsReattach: boolean
  rects: { left: number; top: number; width: number; height: number }[]
  documentX?: number
  documentY?: number
  start?: number
  end?: number
}
