export type RecordingSource = 'tab' | 'window' | 'screen' | 'region'

export type RecorderQuality = '480p' | '720p' | '1080p' | '1440p' | 'source'

export type RecorderFps = 15 | 24 | 30 | 60

export type RecorderFormat = 'webm' | 'mp4'

export type RecorderToolbarSize = 'sm' | 'md' | 'lg'

export type RecorderBrushSize = 'thin' | 'medium' | 'thick'

export type LibraryView = 'grid' | 'list'

export type LibrarySort =
  | 'newest'
  | 'oldest'
  | 'name-asc'
  | 'name-desc'
  | 'longest'
  | 'shortest'
  | 'largest'
  | 'smallest'

export type LibraryFilter = 'all' | 'mine' | 'watchLater'

export interface CropRect {
  x: number
  y: number
  width: number
  height: number
  /** CSS viewport used when the crop was measured (tab capture is often a different pixel size). */
  viewportWidth?: number
  viewportHeight?: number
  devicePixelRatio?: number
  /** Record this box exactly — skip the dashed-guide inset and on-page region chrome. */
  exact?: boolean
}

export interface RecorderToolbarSettings {
  compact: boolean
  autoHide: boolean
  opacity: number
  size: RecorderToolbarSize
  rememberPosition: boolean
  position: { left: number; top: number } | null
  showAnnotations: boolean
  showCursorTools: boolean
  showAudioControls: boolean
  showWebcam: boolean
}

export interface RecorderAnnotationSettings {
  color: string
  size: RecorderBrushSize
}

export interface RecorderSettings {
  enabled: boolean
  mic: boolean
  tabAudio: boolean
  countdown: boolean
  quality: RecorderQuality
  fps: RecorderFps
  format: RecorderFormat
  floatingToolbar: boolean
  showTimer: boolean
  showIndicator: boolean
  autoSave: boolean
  askFilename: boolean
  completionNotification: boolean
  micDeviceId: string
  defaultSource: RecordingSource
  confirmDelete: boolean
  defaultFolderId: string | null
  filenameTemplate: string
  libraryView: LibraryView
  librarySort: LibrarySort
  toolbar: RecorderToolbarSettings
  annotation: RecorderAnnotationSettings
  settingsVersion: number
}

/** Tab capture runs in the offscreen document; window/screen capture in a pinned recorder tab. */
export type RecorderHost = 'offscreen' | 'page'

/** 'stopping': the user pressed Stop and the file is being finalised. */
export type RecorderPhase = 'pending' | 'recording' | 'paused' | 'stopping'

export interface RecorderSession {
  id: string
  source: RecordingSource
  host: RecorderHost
  phase: RecorderPhase
  createdAt: number
  /** Wall-clock time the current recording segment started; 0 while pending. */
  startedAt: number
  /** Total paused milliseconds before the current pause (if any). */
  pausedMs: number
  pausedAt: number
  tabId?: number
  windowId?: number
  /** Recorder tab that owns the stream when host is 'page'. */
  pageTabId?: number
  /** Tab to bring back once the recorder tab has the stream. */
  returnTabId?: number
  /** Wall-clock time when the pre-roll countdown ends and capture begins. */
  countdownUntil?: number
  crop?: CropRect
  micMuted?: boolean
}

export interface CaptionCue {
  id: string
  startMs: number
  endMs: number
  text: string
}

export interface RecordingFolder {
  id: string
  name: string
  createdAt: number
}

export interface RecordingAudioInfo {
  mic: boolean
  tabAudio: boolean
}

export interface RecordingMeta {
  id: string
  name: string
  mimeType: string
  source: RecordingSource
  createdAt: number
  durationMs: number
  size: number
  thumbnail?: string
  width?: number
  height?: number
  fps?: number
  folderId?: string | null
  tags?: string[]
  description?: string
  watchLater?: boolean
  captions?: CaptionCue[]
  audio?: RecordingAudioInfo
}

export interface RecorderOverlayPrefs {
  compact: boolean
  autoHide: boolean
  opacity: number
  size: RecorderToolbarSize
  showTimer: boolean
  showIndicator: boolean
  showAnnotations: boolean
  showCursorTools: boolean
  showAudioControls: boolean
  showWebcam: boolean
  rememberPosition: boolean
  position: { left: number; top: number } | null
  color: string
  brush: RecorderBrushSize
  mic: boolean
  source: RecordingSource
}
