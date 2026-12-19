export type LinkPreviewPosition = 'auto' | 'above' | 'below' | 'left' | 'right'
export type LinkPreviewTheme = 'system' | 'light' | 'dark'
export type LinkPreviewMode = 'compact' | 'expanded'

export type LinkPreviewSizePreset = 'small' | 'medium' | 'large' | 'xlarge' | 'custom'

export interface LinkPreviewSettings {
  /** Master switch. When false the content script removes every listener and renders nothing. */
  enabled: boolean
  /** Hover a link to open a preview after `hoverDelayMs`. Also covers "automatically show preview". */
  hoverEnabled: boolean
  /** Shortcut that previews the focused link, for example `Alt+L`. */
  keyboardEnabled: boolean
  keyboardShortcut: string
  /** Right-click → Browser Toolbox → Preview This Link. */
  contextMenuEnabled: boolean
  hoverDelayMs: number
  closeDelayMs: number
  position: LinkPreviewPosition
  /** Close an unpinned preview when the pointer leaves both the link and the card. */
  closeOnPointerLeave: boolean
  /** Pinned previews ignore pointer-leave and close delays. */
  keepPinnedOpen: boolean
  defaultMode: LinkPreviewMode
  width: number
  height: number
  sizePreset: LinkPreviewSizePreset
  theme: LinkPreviewTheme
  animations: boolean
  contentWebsite: boolean
  contentLocalHtml: boolean
  contentPdf: boolean
  contentImage: boolean
  contentVideo: boolean
  /** Infer the content type from the URL and the link's MIME hint. */
  autoDetectContentType: boolean
  /** Unsupported or disabled content opens in a new tab when explicitly activated. */
  openUnsupportedInNewTab: boolean
  /** Reuse the browser's existing site cookies for authenticated preview pages and assets. */
  useSessionCookies: boolean
  /** Opt-in local history of previewed URLs. Off by default for privacy. */
  historyEnabled: boolean
  /** Bumped when default sizes change. Older saved sizes are replaced by the current defaults once. */
  layoutVersion: number
}

export type LinkPreviewKind =
  'website' | 'image' | 'pdf' | 'video' | 'local-html' | 'local-file' | 'unsupported'

export interface LinkTarget {
  /** Absolute URL resolved against the page, fragment preserved. */
  url: string
  kind: LinkPreviewKind
  protocol: string
  hostname: string
  external: boolean
  /** Text of the link, used as the initial title before any metadata is known. */
  label: string
}

export interface LinkPreviewHistoryEntry {
  url: string
  title: string
  kind: LinkPreviewKind
  at: number
}

export interface LinkSafetyNote {
  id: 'http' | 'label-mismatch' | 'credentials' | 'long-url' | 'punycode' | 'local-file'
  message: string
}
