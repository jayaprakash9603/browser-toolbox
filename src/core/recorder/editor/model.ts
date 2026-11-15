import type { RecordingMeta } from '../types'
import {
  DEFAULT_TRANSFORM,
  FULL_RECT,
  PRIMARY_ASSET_ID,
  type BlurMode,
  type BlurRegion,
  type CropAspect,
  type EditorAsset,
  type EditorClip,
  type EditorHistory,
  type EditorProject,
  type NormalizedRect,
  type TextOverlay,
  type TextPreset,
  type ZoomSegment,
} from './types'
import { clamp, clampRect, clipAtTime, cropForAspect } from './geometry'

const HISTORY_LIMIT = 80
const MIN_CLIP_MS = 120

export function createId(): string {
  return crypto.randomUUID()
}

export function cloneProject(project: EditorProject): EditorProject {
  return structuredClone(project)
}

function defaultText(preset: TextPreset): TextOverlay {
  const shared = {
    fontFamily: 'Inter, system-ui, sans-serif',
    italic: false,
    underline: false,
    color: '#ffffff',
    backgroundColor: '#000000',
    align: 'center' as const,
    letterSpacing: 0,
    lineHeight: 1.2,
    opacity: 1,
    outlineColor: '#000000',
    outlineWidth: 0,
    shadowColor: 'rgba(0,0,0,0.45)',
    shadowBlur: 8,
    rotation: 0,
    animation: 'fade-in' as const,
  }
  if (preset === 'title') {
    return {
      ...shared,
      content: 'Title',
      preset,
      fontSize: 0.08,
      fontWeight: 700,
      backgroundEnabled: false,
      x: 0.1,
      y: 0.38,
      width: 0.8,
      height: 0.18,
    }
  }
  if (preset === 'subtitle') {
    return {
      ...shared,
      content: 'Subtitle',
      preset,
      fontSize: 0.045,
      fontWeight: 500,
      backgroundEnabled: false,
      x: 0.12,
      y: 0.52,
      width: 0.76,
      height: 0.12,
    }
  }
  if (preset === 'lower-third') {
    return {
      ...shared,
      content: 'Lower third',
      preset,
      fontSize: 0.04,
      fontWeight: 650,
      backgroundEnabled: true,
      backgroundColor: '#0f172a',
      align: 'left',
      x: 0.06,
      y: 0.78,
      width: 0.46,
      height: 0.12,
    }
  }
  if (preset === 'body') {
    return {
      ...shared,
      content: 'Body text',
      preset,
      fontSize: 0.032,
      fontWeight: 400,
      backgroundEnabled: false,
      x: 0.12,
      y: 0.62,
      width: 0.76,
      height: 0.16,
    }
  }
  return {
    ...shared,
    content: 'Text',
    preset: 'custom',
    fontSize: 0.05,
    fontWeight: 600,
    backgroundEnabled: false,
    x: 0.2,
    y: 0.4,
    width: 0.6,
    height: 0.16,
  }
}

export function createDefaultProject(recording: RecordingMeta): EditorProject {
  const duration = Math.max(MIN_CLIP_MS, recording.durationMs || MIN_CLIP_MS)
  const primary: EditorAsset = {
    id: PRIMARY_ASSET_ID,
    name: recording.name,
    kind: 'video',
    mimeType: recording.mimeType,
    size: recording.size,
    durationMs: duration,
    width: recording.width,
    height: recording.height,
    recordingId: recording.id,
    createdAt: recording.createdAt,
  }
  const videoClip: EditorClip = {
    id: 'clip-video-primary',
    kind: 'video',
    track: 'video',
    assetId: PRIMARY_ASSET_ID,
    name: recording.name,
    startMs: 0,
    endMs: duration,
    sourceInMs: 0,
    sourceOutMs: duration,
    speed: 1,
    transform: { ...DEFAULT_TRANSFORM },
    volume: 1,
    muted: false,
    fadeInMs: 0,
    fadeOutMs: 0,
    audioLinked: true,
    crop: { ...FULL_RECT },
  }
  return {
    version: 1,
    recordingId: recording.id,
    title: recording.name,
    description: recording.description ?? '',
    tags: recording.tags ? [...recording.tags] : [],
    createdAt: recording.createdAt,
    updatedAt: Date.now(),
    fps: recording.fps || 30,
    sourceWidth: recording.width || 1280,
    sourceHeight: recording.height || 720,
    assets: [primary],
    clips: [videoClip],
    zoomSegments: [],
    blurRegions: [],
    crop: {
      aspect: 'original',
      rect: { ...FULL_RECT },
      rotation: 0,
      flipH: false,
      flipV: false,
    },
    exportWithoutAudio: false,
  }
}

export function projectDuration(project: EditorProject): number {
  const ends = [
    ...project.clips.map((clip) => clip.endMs),
    ...project.zoomSegments.map((segment) => segment.endMs),
    ...project.blurRegions.map((region) => region.endMs),
  ]
  return Math.max(MIN_CLIP_MS, ...ends, 0)
}

export function clipsAtTime(project: EditorProject, timeMs: number, kind?: EditorClip['kind']): EditorClip[] {
  return project.clips.filter((clip) => (!kind || clip.kind === kind) && clipAtTime(clip, timeMs))
}

export function selectedOrPrimary(project: EditorProject, clipId: string | null): EditorClip | undefined {
  return project.clips.find((clip) => clip.id === clipId) ?? project.clips.find((clip) => clip.kind === 'video')
}

export function createHistory(present: EditorProject): EditorHistory {
  return { past: [], present: cloneProject(present), future: [] }
}

export function pushHistory(history: EditorHistory, next: EditorProject): EditorHistory {
  const present = cloneProject(next)
  present.updatedAt = Date.now()
  return {
    past: [...history.past, cloneProject(history.present)].slice(-HISTORY_LIMIT),
    present,
    future: [],
  }
}

export function undoHistory(history: EditorHistory): EditorHistory {
  const previous = history.past[history.past.length - 1]
  if (!previous) return history
  return {
    past: history.past.slice(0, -1),
    present: cloneProject(previous),
    future: [cloneProject(history.present), ...history.future],
  }
}

export function redoHistory(history: EditorHistory): EditorHistory {
  const next = history.future[0]
  if (!next) return history
  return {
    past: [...history.past, cloneProject(history.present)],
    present: cloneProject(next),
    future: history.future.slice(1),
  }
}

export function replaceClip(project: EditorProject, clipId: string, patch: Partial<EditorClip>): EditorProject {
  return {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.map((clip) => (clip.id === clipId ? { ...clip, ...patch, id: clip.id } : clip)),
  }
}

export function addAsset(project: EditorProject, asset: EditorAsset): EditorProject {
  if (project.assets.some((item) => item.id === asset.id)) return project
  return { ...project, updatedAt: Date.now(), assets: [...project.assets, asset] }
}

export function removeAsset(project: EditorProject, assetId: string): EditorProject {
  if (assetId === PRIMARY_ASSET_ID) return project
  return {
    ...project,
    updatedAt: Date.now(),
    assets: project.assets.filter((asset) => asset.id !== assetId),
    clips: project.clips.filter((clip) => clip.assetId !== assetId),
  }
}

function clipFromAsset(asset: EditorAsset, startMs: number, durationMs: number): EditorClip {
  const kind: EditorClip['kind'] = asset.kind === 'audio' ? 'audio' : asset.kind === 'image' || asset.kind === 'gif' ? 'image' : 'video'
  const duration = Math.max(MIN_CLIP_MS, durationMs)
  return {
    id: createId(),
    kind: kind === 'image' && asset.kind === 'gif' ? 'video' : kind,
    track: asset.kind === 'audio' ? 'audio' : 'video',
    assetId: asset.id,
    name: asset.name,
    startMs,
    endMs: startMs + duration,
    sourceInMs: 0,
    sourceOutMs: asset.kind === 'image' ? duration : Math.max(MIN_CLIP_MS, asset.durationMs ?? duration),
    speed: 1,
    transform: { ...DEFAULT_TRANSFORM },
    volume: 1,
    muted: false,
    fadeInMs: 0,
    fadeOutMs: 0,
    audioLinked: asset.kind !== 'audio',
    crop: { ...FULL_RECT },
  }
}

export function addAssetToTimeline(project: EditorProject, assetId: string, atMs = projectDuration(project)): EditorProject {
  const asset = project.assets.find((item) => item.id === assetId)
  if (!asset) return project
  const duration =
    asset.kind === 'image' ? 3000 : Math.max(MIN_CLIP_MS, asset.durationMs ?? 3000)
  const clip = clipFromAsset(asset, Math.max(0, atMs), duration)
  if (asset.kind === 'video' || asset.kind === 'gif') {
    // Videos occupy the video track; keep audio linked until Detach Audio.
  }
  return { ...project, updatedAt: Date.now(), clips: [...project.clips, clip] }
}

export function addTextClip(project: EditorProject, preset: TextPreset, atMs: number): EditorProject {
  const duration = 4000
  const start = clamp(atMs, 0, Math.max(0, projectDuration(project)))
  const clip: EditorClip = {
    id: createId(),
    kind: 'text',
    track: 'text',
    name: preset === 'custom' ? 'Text' : preset.replace('-', ' '),
    startMs: start,
    endMs: start + duration,
    sourceInMs: 0,
    sourceOutMs: duration,
    speed: 1,
    transform: { ...DEFAULT_TRANSFORM },
    volume: 1,
    muted: true,
    fadeInMs: 0,
    fadeOutMs: 0,
    audioLinked: false,
    crop: { ...FULL_RECT },
    text: defaultText(preset),
  }
  return { ...project, updatedAt: Date.now(), clips: [...project.clips, clip] }
}

export function duplicateClip(project: EditorProject, clipId: string): EditorProject {
  const clip = project.clips.find((item) => item.id === clipId)
  if (!clip) return project
  const copy: EditorClip = {
    ...cloneProject({ ...project, clips: [clip] }).clips[0],
    id: createId(),
    name: `${clip.name} copy`,
    startMs: clip.endMs,
    endMs: clip.endMs + (clip.endMs - clip.startMs),
  }
  return { ...project, updatedAt: Date.now(), clips: [...project.clips, copy] }
}

export function deleteClip(project: EditorProject, clipId: string): EditorProject {
  const clip = project.clips.find((item) => item.id === clipId)
  if (!clip) return project
  if (clip.id === 'clip-video-primary' && project.clips.filter((item) => item.kind === 'video').length < 2) return project
  return { ...project, updatedAt: Date.now(), clips: project.clips.filter((item) => item.id !== clipId) }
}

export function splitClip(project: EditorProject, clipId: string, atMs: number): EditorProject {
  const clip = project.clips.find((item) => item.id === clipId)
  if (!clip) return project
  if (atMs <= clip.startMs + MIN_CLIP_MS || atMs >= clip.endMs - MIN_CLIP_MS) return project
  const offset = atMs - clip.startMs
  const left: EditorClip = {
    ...clip,
    endMs: atMs,
    sourceOutMs: clip.sourceInMs + offset * (clip.speed || 1),
  }
  const right: EditorClip = {
    ...clip,
    id: createId(),
    startMs: atMs,
    sourceInMs: clip.sourceInMs + offset * (clip.speed || 1),
  }
  return {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.flatMap((item) => (item.id === clipId ? [left, right] : [item])),
  }
}

export function trimClip(project: EditorProject, clipId: string, startMs: number, endMs: number): EditorProject {
  const clip = project.clips.find((item) => item.id === clipId)
  if (!clip) return project
  const nextStart = Math.max(0, Math.min(startMs, endMs - MIN_CLIP_MS))
  const nextEnd = Math.max(nextStart + MIN_CLIP_MS, endMs)
  const delta = nextStart - clip.startMs
  return replaceClip(project, clipId, {
    startMs: nextStart,
    endMs: nextEnd,
    sourceInMs: Math.max(0, clip.sourceInMs + delta * (clip.speed || 1)),
    sourceOutMs: clip.sourceInMs + (nextEnd - clip.startMs) * (clip.speed || 1),
  })
}

export function moveClip(project: EditorProject, clipId: string, startMs: number): EditorProject {
  const clip = project.clips.find((item) => item.id === clipId)
  if (!clip) return project
  const duration = clip.endMs - clip.startMs
  const nextStart = Math.max(0, startMs)
  return replaceClip(project, clipId, { startMs: nextStart, endMs: nextStart + duration })
}

export function detachAudio(project: EditorProject, clipId: string): EditorProject {
  const clip = project.clips.find((item) => item.id === clipId)
  if (!clip || clip.kind !== 'video' || !clip.audioLinked) return project
  const audio: EditorClip = {
    ...clip,
    id: createId(),
    kind: 'audio',
    track: 'audio',
    name: `${clip.name} audio`,
    audioLinked: false,
    muted: false,
    transform: { ...DEFAULT_TRANSFORM },
    text: undefined,
  }
  const mutedVideo = { ...clip, audioLinked: false, muted: true, volume: 0 }
  return {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.map((item) => (item.id === clipId ? mutedVideo : item)).concat(audio),
  }
}

export function addZoomSegment(
  project: EditorProject,
  input: Partial<ZoomSegment> & Pick<ZoomSegment, 'startMs' | 'endMs'>,
): EditorProject {
  const segment: ZoomSegment = {
    id: createId(),
    fromScale: 1,
    toScale: 1.6,
    fromX: 0.5,
    fromY: 0.5,
    toX: 0.5,
    toY: 0.5,
    transitionMs: Math.min(400, Math.max(0, input.endMs - input.startMs)),
    ...input,
  }
  return { ...project, updatedAt: Date.now(), zoomSegments: [...project.zoomSegments, segment] }
}

export function updateZoomSegment(project: EditorProject, id: string, patch: Partial<ZoomSegment>): EditorProject {
  return {
    ...project,
    updatedAt: Date.now(),
    zoomSegments: project.zoomSegments.map((segment) => (segment.id === id ? { ...segment, ...patch, id } : segment)),
  }
}

export function deleteZoomSegment(project: EditorProject, id: string): EditorProject {
  return { ...project, updatedAt: Date.now(), zoomSegments: project.zoomSegments.filter((segment) => segment.id !== id) }
}

export function duplicateZoomSegment(project: EditorProject, id: string): EditorProject {
  const segment = project.zoomSegments.find((item) => item.id === id)
  if (!segment) return project
  const duration = segment.endMs - segment.startMs
  return addZoomSegment(project, {
    ...segment,
    id: createId(),
    startMs: segment.endMs,
    endMs: segment.endMs + duration,
  })
}

export function addBlurRegion(
  project: EditorProject,
  input: Partial<BlurRegion> & { startMs: number; endMs: number; rect: NormalizedRect },
): EditorProject {
  const region: BlurRegion = {
    id: createId(),
    mode: 'gaussian',
    intensity: 18,
    color: '#000000',
    keyframes: [],
    ...input,
    rect: clampRect(input.rect),
  }
  return { ...project, updatedAt: Date.now(), blurRegions: [...project.blurRegions, region] }
}

export function updateBlurRegion(project: EditorProject, id: string, patch: Partial<BlurRegion>): EditorProject {
  return {
    ...project,
    updatedAt: Date.now(),
    blurRegions: project.blurRegions.map((region) =>
      region.id === id ? { ...region, ...patch, id, rect: patch.rect ? clampRect(patch.rect) : region.rect } : region,
    ),
  }
}

export function deleteBlurRegion(project: EditorProject, id: string): EditorProject {
  return { ...project, updatedAt: Date.now(), blurRegions: project.blurRegions.filter((region) => region.id !== id) }
}

export function duplicateBlurRegion(project: EditorProject, id: string): EditorProject {
  const region = project.blurRegions.find((item) => item.id === id)
  if (!region) return project
  return addBlurRegion(project, { ...region, id: createId() })
}

export function addBlurKeyframe(project: EditorProject, id: string, timeMs: number, rect: NormalizedRect): EditorProject {
  const region = project.blurRegions.find((item) => item.id === id)
  if (!region) return project
  const existing = region.keyframes.filter((frame) => Math.abs(frame.timeMs - timeMs) > 40)
  return updateBlurRegion(project, id, {
    keyframes: [...existing, { timeMs, rect: clampRect(rect) }].sort((a, b) => a.timeMs - b.timeMs),
  })
}

export function setCropAspect(project: EditorProject, aspect: CropAspect): EditorProject {
  const rect = cropForAspect(project.sourceWidth, project.sourceHeight, aspect, project.crop.rect)
  return { ...project, updatedAt: Date.now(), crop: { ...project.crop, aspect, rect } }
}

export function setCropRect(project: EditorProject, rect: NormalizedRect): EditorProject {
  return { ...project, updatedAt: Date.now(), crop: { ...project.crop, aspect: 'custom', rect: clampRect(rect) } }
}

export function rotateProject(project: EditorProject, degrees: 90 | 180 | 270): EditorProject {
  const next = ((project.crop.rotation + degrees) % 360) as 0 | 90 | 180 | 270
  return { ...project, updatedAt: Date.now(), crop: { ...project.crop, rotation: next } }
}

export function flipProject(project: EditorProject, axis: 'h' | 'v'): EditorProject {
  return {
    ...project,
    updatedAt: Date.now(),
    crop: {
      ...project.crop,
      flipH: axis === 'h' ? !project.crop.flipH : project.crop.flipH,
      flipV: axis === 'v' ? !project.crop.flipV : project.crop.flipV,
    },
  }
}

export function centerCrop(project: EditorProject): EditorProject {
  const rect = project.crop.rect
  return setCropRect(project, {
    ...rect,
    x: (1 - rect.width) / 2,
    y: (1 - rect.height) / 2,
  })
}

export function resetCrop(project: EditorProject): EditorProject {
  return {
    ...project,
    updatedAt: Date.now(),
    crop: { aspect: 'original', rect: { ...FULL_RECT }, rotation: 0, flipH: false, flipV: false },
  }
}

export const BLUR_MODES: BlurMode[] = ['gaussian', 'pixelate', 'solid', 'soft']
