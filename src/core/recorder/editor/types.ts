export const EDITOR_TOOLS = ['media', 'text', 'zoom', 'blur', 'crop', 'audio', 'details'] as const
export type EditorTool = (typeof EDITOR_TOOLS)[number]

export const PRIMARY_ASSET_ID = 'primary'

export type EditorAssetKind = 'video' | 'audio' | 'image' | 'gif'
export type EditorClipKind = 'video' | 'audio' | 'image' | 'text'
export type EditorTrackId = 'video' | 'audio' | 'text' | 'effects'
export type BlurMode = 'gaussian' | 'pixelate' | 'solid' | 'soft'
export type TextAlign = 'left' | 'center' | 'right'
export type TextAnimation = 'none' | 'fade-in' | 'fade-out' | 'fade' | 'slide-in' | 'slide-out' | 'scale'
export type CropAspect = 'original' | '16:9' | '9:16' | '1:1' | '4:3' | '3:2' | '4:5' | 'custom'
export type TextPreset = 'title' | 'subtitle' | 'body' | 'custom' | 'lower-third'

export interface NormalizedRect {
  x: number
  y: number
  width: number
  height: number
}

export interface EditorAsset {
  id: string
  name: string
  kind: EditorAssetKind
  mimeType: string
  size: number
  durationMs?: number
  width?: number
  height?: number
  /** Library recording whose blob stays in the original chunks store. */
  recordingId?: string
  createdAt: number
}

export interface ClipTransform {
  x: number
  y: number
  scale: number
  rotation: number
  flipH: boolean
  flipV: boolean
  opacity: number
}

export interface EditorClip {
  id: string
  kind: EditorClipKind
  track: EditorTrackId
  assetId?: string
  name: string
  startMs: number
  endMs: number
  sourceInMs: number
  sourceOutMs: number
  speed: number
  transform: ClipTransform
  volume: number
  muted: boolean
  fadeInMs: number
  fadeOutMs: number
  /** When false, the video clip's audio is ignored (used after Detach Audio). */
  audioLinked: boolean
  crop: NormalizedRect
  text?: TextOverlay
}

export interface TextOverlay {
  content: string
  preset: TextPreset
  fontFamily: string
  fontSize: number
  fontWeight: number
  italic: boolean
  underline: boolean
  color: string
  backgroundColor: string
  backgroundEnabled: boolean
  align: TextAlign
  letterSpacing: number
  lineHeight: number
  opacity: number
  outlineColor: string
  outlineWidth: number
  shadowColor: string
  shadowBlur: number
  x: number
  y: number
  width: number
  height: number
  rotation: number
  animation: TextAnimation
}

export interface ZoomSegment {
  id: string
  startMs: number
  endMs: number
  fromScale: number
  toScale: number
  fromX: number
  fromY: number
  toX: number
  toY: number
  transitionMs: number
}

export interface BlurKeyframe {
  timeMs: number
  rect: NormalizedRect
}

export interface BlurRegion {
  id: string
  startMs: number
  endMs: number
  rect: NormalizedRect
  mode: BlurMode
  intensity: number
  color: string
  keyframes: BlurKeyframe[]
}

export interface ProjectCrop {
  aspect: CropAspect
  rect: NormalizedRect
  rotation: 0 | 90 | 180 | 270
  flipH: boolean
  flipV: boolean
}

export interface EditorProject {
  version: 1
  recordingId: string
  title: string
  description: string
  tags: string[]
  createdAt: number
  updatedAt: number
  fps: number
  sourceWidth: number
  sourceHeight: number
  assets: EditorAsset[]
  clips: EditorClip[]
  zoomSegments: ZoomSegment[]
  blurRegions: BlurRegion[]
  crop: ProjectCrop
  exportWithoutAudio: boolean
}

export interface EditorHistory {
  past: EditorProject[]
  present: EditorProject
  future: EditorProject[]
}

export interface MediaDetails {
  filename: string
  fileSize: number
  durationMs?: number
  mimeType: string
  videoCodec: string
  audioCodec: string
  width?: number
  height?: number
  aspectRatio?: string
  frameRate?: number
  bitrate?: number
  createdAt?: number
  audioTracks?: number
  videoTracks?: number
  sampleRate?: number
  channelCount?: number
  transparent?: boolean
}

export const UNKNOWN_META = 'Unknown'

export const DEFAULT_TRANSFORM: ClipTransform = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  flipH: false,
  flipV: false,
  opacity: 1,
}

export const FULL_RECT: NormalizedRect = { x: 0, y: 0, width: 1, height: 1 }

export const ASPECT_RATIOS: Record<Exclude<CropAspect, 'original' | 'custom'>, number> = {
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '1:1': 1,
  '4:3': 4 / 3,
  '3:2': 3 / 2,
  '4:5': 4 / 5,
}

export const TEXT_FONTS = [
  'Inter, system-ui, sans-serif',
  'Georgia, "Times New Roman", serif',
  'ui-monospace, "JetBrains Mono", monospace',
  'system-ui, sans-serif',
] as const
