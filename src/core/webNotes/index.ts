export { WEB_NOTES_ROUTE, WEB_NOTES_TOOL_ID } from './types'
export type {
  CardDensity,
  MarkerStyle,
  ResolvedAnchor,
  TextQuoteMatch,
  UrlMatchingMode,
  WebNoteAnchor,
  WebNoteAuthor,
  WebNoteComment,
  WebNoteExportPayload,
  WebNoteFilter,
  WebNoteHitRect,
  WebNoteChecklistItem,
  WebNoteIndex,
  WebNoteIntent,
  WebNotePage,
  WebNotePageRecord,
  WebNoteReply,
  WebNoteSettings,
  WebNoteStatus,
  WebNoteSummary,
  WebNoteType,
} from './types'
export {
  DEFAULT_TAGS,
  DEFAULT_WEB_NOTES_SETTINGS,
  HIGHLIGHT_COLORS,
  TRACKING_PARAMS,
  WEB_NOTES_FRAME_CHIP_ID,
  WEB_NOTES_HIT_PAD_ATTR,
  WEB_NOTES_HOST_ID,
  WEB_NOTES_HOST_SOURCE,
  WEB_NOTES_MESSAGE_SOURCE,
  WEB_NOTES_MIN_SELECTION,
  WEB_NOTES_SETTINGS_KEY,
  WEB_NOTES_SIDEBAR_MAX,
  WEB_NOTES_SIDEBAR_MIN,
  WEB_NOTES_UNDO_MS,
  WEB_NOTES_Z_INDEX,
  pageStorageKey,
} from './constants'
export {
  commentBelongsToFrame,
  frameUrlsMatch,
  isWebNotesTopFrame,
  normalizeFrameUrl,
  stampFrameAnchor,
} from './frames'
export type { WebNoteFrameSelectionIntent, WebNoteFrameSelectionPayload } from './frames'
export { createId, hashString, initialsFromName } from './id'
export { createPageRecord, isExcludedHost, matchingUrl, pageIdFor, parsePageUrl } from './url'
export { fingerprintPage } from './fingerprint'
export { clip, normalizeForMatch, normalizeQuote, relativeTime, surroundingContext } from './text'
export { confidenceBand, createTextAnchor, needsReattach, resolveTextQuote } from './anchors'
export { authorFromSettings, isFeatureActive, normalizeWebNoteSettings, selectionToolbarAllowed } from './settings'
export {
  addReply,
  createComment,
  editComment,
  filterComments,
  matchesFilter,
  moveComments,
  purgeExpiredDeletes,
  replaceComment,
  searchComments,
  setCommentChecklist,
  setCommentColor,
  setCommentPinned,
  setCommentStatus,
  setCommentTags,
  softDeleteComment,
  summarizeComments,
  undoDeleteComment,
  visibleComments,
} from './comments'
export { buildExportPayload, commentsToCsv, parseExportPayload } from './export'
export {
  clearAllWebNotes,
  clearPageComments,
  estimateWebNotesUsage,
  isQuotaError,
  loadAllPageRecords,
  loadPageRecord,
  loadWebNoteIndex,
  loadWebNoteSettings,
  resolvePageContext,
  savePageRecord,
  updateWebNoteSettings,
  upsertPageComments,
  watchWebNotes,
} from './storage'
