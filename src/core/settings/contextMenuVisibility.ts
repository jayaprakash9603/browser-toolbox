export type ContextMenuVisibilityKey =
  | 'openPanel'
  | 'clipboardHistory'
  | 'colorPicker'
  | 'screenshot'
  | 'screenRecorder'
  | 'tasks'
  | 'readingList'
  | 'bookmarks'
  | 'saveImageAs'
  | 'pictureInPicture'
  | 'siteQuickActions'
  | 'chatPulse'
  | 'downloadManager'
  | 'historyManager'
  | 'mobileSimulator'
  | 'draw'
  | 'atsKeywords'
  | 'webNotes'

export type ContextMenuVisibility = Record<ContextMenuVisibilityKey, boolean>

export const DEFAULT_CONTEXT_MENU_VISIBILITY: ContextMenuVisibility = {
  openPanel: true,
  clipboardHistory: true,
  colorPicker: true,
  screenshot: true,
  screenRecorder: true,
  tasks: true,
  readingList: true,
  bookmarks: true,
  saveImageAs: true,
  pictureInPicture: true,
  siteQuickActions: true,
  chatPulse: true,
  downloadManager: false,
  historyManager: false,
  mobileSimulator: true,
  draw: true,
  // Opt-in: sends selected text to the backend AI, so it stays off until the user enables it.
  atsKeywords: false,
  webNotes: true,
}

export function resolveContextMenuVisibility(
  stored?: Partial<{ contextMenu?: Partial<ContextMenuVisibility> }>,
): ContextMenuVisibility {
  return {
    ...DEFAULT_CONTEXT_MENU_VISIBILITY,
    ...stored?.contextMenu,
    // Downloads and History stay in Browser Toolkit, not on the page right-click menu.
    downloadManager: false,
    historyManager: false,
  }
}
