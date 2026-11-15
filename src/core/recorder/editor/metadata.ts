import { UNKNOWN_META, type EditorAsset, type EditorClip, type EditorProject, type MediaDetails } from './types'
import { aspectLabel, outputSize } from './geometry'
import { projectDuration } from './model'

function codecFromMime(mimeType: string, kind: 'video' | 'audio'): string {
  const match = mimeType.match(kind === 'video' ? /codecs=.*?(vp[89]|avc1|av01|h264|h265)/i : /codecs=.*?(opus|vorbis|aac|mp4a|pcm)/i)
  return match?.[1] ? match[1] : UNKNOWN_META
}

export function detailsFromAsset(asset: EditorAsset, extra?: Partial<MediaDetails>): MediaDetails {
  const width = extra?.width ?? asset.width
  const height = extra?.height ?? asset.height
  return {
    filename: asset.name,
    fileSize: asset.size,
    durationMs: extra?.durationMs ?? asset.durationMs,
    mimeType: asset.mimeType || UNKNOWN_META,
    videoCodec: asset.kind === 'audio' || asset.kind === 'image' ? UNKNOWN_META : codecFromMime(asset.mimeType, 'video'),
    audioCodec: asset.kind === 'image' ? UNKNOWN_META : codecFromMime(asset.mimeType, 'audio'),
    width,
    height,
    aspectRatio: width && height ? aspectLabel(width, height) : UNKNOWN_META,
    frameRate: extra?.frameRate,
    bitrate: extra?.bitrate,
    createdAt: asset.createdAt,
    audioTracks: extra?.audioTracks,
    videoTracks: extra?.videoTracks,
    sampleRate: extra?.sampleRate,
    channelCount: extra?.channelCount,
    transparent: extra?.transparent,
  }
}

export function clipDetails(clip: EditorClip, asset?: EditorAsset): Record<string, string | number | boolean> {
  return {
    name: clip.name,
    kind: clip.kind,
    startMs: clip.startMs,
    endMs: clip.endMs,
    durationMs: clip.endMs - clip.startMs,
    sourceInMs: clip.sourceInMs,
    sourceOutMs: clip.sourceOutMs,
    speed: clip.speed,
    x: clip.transform.x,
    y: clip.transform.y,
    scale: clip.transform.scale,
    rotation: clip.transform.rotation,
    opacity: clip.transform.opacity,
    volume: clip.volume,
    muted: clip.muted,
    fadeInMs: clip.fadeInMs,
    fadeOutMs: clip.fadeOutMs,
    audioLinked: clip.audioLinked,
    source: asset?.name ?? UNKNOWN_META,
  }
}

export function projectDetails(project: EditorProject): Record<string, string | number> {
  const size = outputSize(project)
  return {
    title: project.title,
    durationMs: projectDuration(project),
    canvasWidth: size.width,
    canvasHeight: size.height,
    fps: project.fps || UNKNOWN_META,
    videoClips: project.clips.filter((clip) => clip.kind === 'video').length,
    audioClips: project.clips.filter((clip) => clip.kind === 'audio').length,
    imageClips: project.clips.filter((clip) => clip.kind === 'image').length,
    textElements: project.clips.filter((clip) => clip.kind === 'text').length,
    effects: project.zoomSegments.length + project.blurRegions.length,
    lastModified: project.updatedAt,
  }
}

export function inspectImageTransparency(mimeType: string): boolean | undefined {
  if (!mimeType) return undefined
  if (mimeType.includes('png') || mimeType.includes('webp') || mimeType.includes('gif')) return true
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return false
  return undefined
}

