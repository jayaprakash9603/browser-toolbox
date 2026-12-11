import type {
  RecorderAnnotationSettings,
  RecorderOverlayPrefs,
  RecorderQuality,
  RecorderSettings,
  RecorderToolbarSettings,
  RecordingSource,
} from './types'

export const DEFAULT_TOOLBAR_SETTINGS: RecorderToolbarSettings = {
  compact: false,
  autoHide: false,
  opacity: 0.95,
  size: 'md',
  rememberPosition: true,
  position: null,
  showAnnotations: true,
  showCursorTools: true,
  showAudioControls: true,
  showWebcam: true,
}

export const DEFAULT_ANNOTATION_SETTINGS: RecorderAnnotationSettings = {
  color: '#ef4444',
  size: 'medium',
}

export const RECORDER_SETTINGS_VERSION = 2

export const DEFAULT_RECORDER_SETTINGS: RecorderSettings = {
  settingsVersion: RECORDER_SETTINGS_VERSION,
  enabled: true,
  mic: false,
  tabAudio: true,
  countdown: true,
  quality: '1080p',
  fps: 30,
  format: 'webm',
  floatingToolbar: true,
  showTimer: true,
  showIndicator: true,
  autoSave: true,
  askFilename: false,
  completionNotification: false,
  micDeviceId: '',
  defaultSource: 'tab',
  confirmDelete: true,
  defaultFolderId: null,
  filenameTemplate: 'Recording {date} {time}',
  libraryView: 'grid',
  librarySort: 'newest',
  toolbar: DEFAULT_TOOLBAR_SETTINGS,
  annotation: DEFAULT_ANNOTATION_SETTINGS,
}

const STORAGE_KEY = 'recorderSettings'

const QUALITIES: RecorderQuality[] = ['480p', '720p', '1080p', '1440p', 'source']
const FPS_VALUES = [15, 24, 30, 60] as const
const SOURCES: RecordingSource[] = ['tab', 'window', 'screen', 'region']

function asQuality(value: unknown): RecorderQuality {
  return QUALITIES.includes(value as RecorderQuality) ? (value as RecorderQuality) : DEFAULT_RECORDER_SETTINGS.quality
}

function asFps(value: unknown): RecorderSettings['fps'] {
  return FPS_VALUES.includes(value as RecorderSettings['fps'])
    ? (value as RecorderSettings['fps'])
    : DEFAULT_RECORDER_SETTINGS.fps
}

function asSource(value: unknown): RecordingSource {
  return SOURCES.includes(value as RecordingSource) ? (value as RecordingSource) : DEFAULT_RECORDER_SETTINGS.defaultSource
}

function asCompletionNotification(raw?: Partial<RecorderSettings> | null): boolean {
  const isCurrentVersion = raw?.settingsVersion === RECORDER_SETTINGS_VERSION
  return isCurrentVersion && typeof raw?.completionNotification === 'boolean'
    ? raw.completionNotification
    : DEFAULT_RECORDER_SETTINGS.completionNotification
}

export function mergeRecorderSettings(raw?: Partial<RecorderSettings> | null): RecorderSettings {
  const toolbar = { ...DEFAULT_TOOLBAR_SETTINGS, ...(raw?.toolbar ?? {}) }
  const annotation = { ...DEFAULT_ANNOTATION_SETTINGS, ...(raw?.annotation ?? {}) }
  const merged: RecorderSettings = {
    ...DEFAULT_RECORDER_SETTINGS,
    ...raw,
    settingsVersion: RECORDER_SETTINGS_VERSION,
    completionNotification: asCompletionNotification(raw),
    toolbar: {
      ...toolbar,
      opacity: Math.min(1, Math.max(0.4, Number(toolbar.opacity) || DEFAULT_TOOLBAR_SETTINGS.opacity)),
      position: toolbar.position ?? null,
    },
    annotation,
    quality: asQuality(raw?.quality ?? DEFAULT_RECORDER_SETTINGS.quality),
    fps: asFps(raw?.fps ?? DEFAULT_RECORDER_SETTINGS.fps),
    format: raw?.format === 'mp4' ? 'mp4' : 'webm',
    defaultSource: asSource(raw?.defaultSource),
    libraryView: raw?.libraryView === 'list' ? 'list' : 'grid',
    librarySort: raw?.librarySort ?? DEFAULT_RECORDER_SETTINGS.librarySort,
    micDeviceId: typeof raw?.micDeviceId === 'string' ? raw.micDeviceId : '',
    defaultFolderId: raw?.defaultFolderId ?? null,
    filenameTemplate:
      typeof raw?.filenameTemplate === 'string' && raw.filenameTemplate.trim()
        ? raw.filenameTemplate
        : DEFAULT_RECORDER_SETTINGS.filenameTemplate,
  }
  return merged
}

export function overlayPrefsFromSettings(
  settings: RecorderSettings,
  source: RecordingSource,
): RecorderOverlayPrefs {
  return {
    compact: settings.toolbar.compact,
    autoHide: settings.toolbar.autoHide,
    opacity: settings.toolbar.opacity,
    size: settings.toolbar.size,
    showTimer: settings.showTimer,
    showIndicator: settings.showIndicator,
    showAnnotations: settings.toolbar.showAnnotations,
    showCursorTools: settings.toolbar.showCursorTools,
    showAudioControls: settings.toolbar.showAudioControls,
    showWebcam: settings.toolbar.showWebcam,
    rememberPosition: settings.toolbar.rememberPosition,
    position: settings.toolbar.position,
    color: settings.annotation.color,
    brush: settings.annotation.size,
    mic: settings.mic,
    source,
  }
}

export async function loadRecorderSettings(): Promise<RecorderSettings> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return { ...mergeRecorderSettings() }
  }
  const stored = await chrome.storage.local.get(STORAGE_KEY)
  return mergeRecorderSettings(stored[STORAGE_KEY] as Partial<RecorderSettings> | undefined)
}

export async function saveRecorderSettings(patch: Partial<RecorderSettings>): Promise<RecorderSettings> {
  const current = await loadRecorderSettings()
  const next = mergeRecorderSettings({
    ...current,
    ...patch,
    toolbar: { ...current.toolbar, ...patch.toolbar },
    annotation: { ...current.annotation, ...patch.annotation },
  })
  await chrome.storage.local.set({ [STORAGE_KEY]: next })
  return next
}

export function videoConstraints(quality: RecorderQuality): { width?: number; height?: number } {
  switch (quality) {
    case '480p':
      return { width: 854, height: 480 }
    case '720p':
      return { width: 1280, height: 720 }
    case '1080p':
      return { width: 1920, height: 1080 }
    case '1440p':
      return { width: 2560, height: 1440 }
    default:
      return {}
  }
}

export function isTabLikeSource(source: RecordingSource): boolean {
  return source === 'tab' || source === 'region'
}
