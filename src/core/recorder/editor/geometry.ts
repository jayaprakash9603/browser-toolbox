import {
  ASPECT_RATIOS,
  type BlurRegion,
  type CropAspect,
  type EditorClip,
  type EditorProject,
  type NormalizedRect,
  type TextOverlay,
  type ZoomSegment,
} from './types'

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function clampRect(rect: NormalizedRect): NormalizedRect {
  const x = clamp(rect.x, 0, 0.98)
  const y = clamp(rect.y, 0, 0.98)
  const width = clamp(rect.width, 0.02, 1 - x)
  const height = clamp(rect.height, 0.02, 1 - y)
  return { x, y, width, height }
}

export function even(value: number): number {
  const rounded = Math.max(2, Math.round(value))
  return rounded % 2 === 0 ? rounded : rounded + 1
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * clamp(t, 0, 1)
}

export function coverTime(startMs: number, endMs: number, timeMs: number): boolean {
  return timeMs >= startMs && timeMs < endMs
}

export function clipAtTime(clip: EditorClip, timeMs: number): boolean {
  return coverTime(clip.startMs, clip.endMs, timeMs)
}

export function sourceTimeMs(clip: EditorClip, timeMs: number): number {
  const local = Math.max(0, timeMs - clip.startMs)
  return clip.sourceInMs + local * (clip.speed || 1)
}

export function fadeGain(
  timeMs: number,
  startMs: number,
  endMs: number,
  fadeInMs: number,
  fadeOutMs: number,
  volume: number,
  muted: boolean,
): number {
  if (muted) return 0
  const vol = clamp(volume, 0, 1.5)
  if (vol === 0) return 0
  const into = timeMs - startMs
  const remain = endMs - timeMs
  let gain = vol
  if (fadeInMs > 0 && into < fadeInMs) gain *= clamp(into / fadeInMs, 0, 1)
  if (fadeOutMs > 0 && remain < fadeOutMs) gain *= clamp(remain / fadeOutMs, 0, 1)
  return clamp(gain, 0, 1.5)
}

export function zoomAt(
  segments: readonly ZoomSegment[],
  timeMs: number,
): { scale: number; x: number; y: number } {
  const active = segments.find((segment) => coverTime(segment.startMs, segment.endMs, timeMs))
  if (!active) return { scale: 1, x: 0.5, y: 0.5 }
  const span = Math.max(1, active.endMs - active.startMs)
  const transition = clamp(active.transitionMs, 0, span)
  const t =
    transition <= 0
      ? 1
      : clamp((timeMs - active.startMs) / transition, 0, 1)
  return {
    scale: lerp(active.fromScale, active.toScale, t),
    x: lerp(active.fromX, active.toX, t),
    y: lerp(active.fromY, active.toY, t),
  }
}

export function blurRectAt(region: BlurRegion, timeMs: number): NormalizedRect {
  if (region.keyframes.length === 0) return region.rect
  const frames = [...region.keyframes].sort((a, b) => a.timeMs - b.timeMs)
  if (timeMs <= frames[0].timeMs) return frames[0].rect
  const last = frames[frames.length - 1]
  if (timeMs >= last.timeMs) return last.rect
  for (let i = 0; i < frames.length - 1; i += 1) {
    const a = frames[i]
    const b = frames[i + 1]
    if (timeMs >= a.timeMs && timeMs <= b.timeMs) {
      const t = (timeMs - a.timeMs) / Math.max(1, b.timeMs - a.timeMs)
      return {
        x: lerp(a.rect.x, b.rect.x, t),
        y: lerp(a.rect.y, b.rect.y, t),
        width: lerp(a.rect.width, b.rect.width, t),
        height: lerp(a.rect.height, b.rect.height, t),
      }
    }
  }
  return region.rect
}

export function cropForAspect(sourceW: number, sourceH: number, aspect: CropAspect, custom?: NormalizedRect): NormalizedRect {
  if (aspect === 'original') return { x: 0, y: 0, width: 1, height: 1 }
  if (aspect === 'custom') return clampRect(custom ?? { x: 0, y: 0, width: 1, height: 1 })
  const ratio = ASPECT_RATIOS[aspect]
  const sourceRatio = sourceW / Math.max(1, sourceH)
  if (sourceRatio > ratio) {
    const width = ratio / sourceRatio
    return { x: (1 - width) / 2, y: 0, width, height: 1 }
  }
  const height = sourceRatio / ratio
  return { x: 0, y: (1 - height) / 2, width: 1, height }
}

export function outputSize(project: EditorProject): { width: number; height: number } {
  const srcW = Math.max(2, project.sourceWidth || 1280)
  const srcH = Math.max(2, project.sourceHeight || 720)
  const crop = project.crop.rect
  let width = crop.width * srcW
  let height = crop.height * srcH
  if (project.crop.rotation === 90 || project.crop.rotation === 270) {
    const swapped = width
    width = height
    height = swapped
  }
  return { width: even(width), height: even(height) }
}

export function aspectLabel(width: number, height: number): string {
  if (!width || !height) return 'Unknown'
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
  const d = gcd(width, height)
  return `${width / d}:${height / d}`
}

export function textAnim(overlay: TextOverlay, clip: EditorClip, timeMs: number): { opacity: number; dx: number; dy: number; scale: number } {
  const duration = Math.max(1, clip.endMs - clip.startMs)
  const t = clamp((timeMs - clip.startMs) / duration, 0, 1)
  const fade = 0.18
  const base = overlay.opacity
  switch (overlay.animation) {
    case 'fade-in':
      return { opacity: base * clamp(t / fade, 0, 1), dx: 0, dy: 0, scale: 1 }
    case 'fade-out':
      return { opacity: base * clamp((1 - t) / fade, 0, 1), dx: 0, dy: 0, scale: 1 }
    case 'fade':
      return { opacity: base * clamp(t / fade, 0, 1) * clamp((1 - t) / fade, 0, 1), dx: 0, dy: 0, scale: 1 }
    case 'slide-in':
      return { opacity: base, dx: (1 - clamp(t / fade, 0, 1)) * -40, dy: 0, scale: 1 }
    case 'slide-out':
      return { opacity: base, dx: (1 - clamp((1 - t) / fade, 0, 1)) * 40, dy: 0, scale: 1 }
    case 'scale':
      return { opacity: base, dx: 0, dy: 0, scale: lerp(0.86, 1, clamp(t / fade, 0, 1)) }
    default:
      return { opacity: base, dx: 0, dy: 0, scale: 1 }
  }
}

export function zoomDrawRect(
  canvasW: number,
  canvasH: number,
  zoom: { scale: number; x: number; y: number },
): { dx: number; dy: number; dw: number; dh: number } {
  const scale = Math.max(0.25, zoom.scale)
  const dw = canvasW * scale
  const dh = canvasH * scale
  const dx = canvasW / 2 - zoom.x * dw
  const dy = canvasH / 2 - zoom.y * dh
  return { dx, dy, dw, dh }
}

export function downsamplePeaks(channel: ArrayLike<number>, buckets: number): number[] {
  const count = Math.max(1, Math.min(512, buckets))
  const length = channel.length
  if (length === 0) return Array.from({ length: count }, () => 0)
  const peaks: number[] = []
  const step = length / count
  for (let i = 0; i < count; i += 1) {
    const start = Math.floor(i * step)
    const end = Math.max(start + 1, Math.floor((i + 1) * step))
    let max = 0
    for (let s = start; s < end; s += 1) {
      const value = Math.abs(channel[s] ?? 0)
      if (value > max) max = value
    }
    peaks.push(max)
  }
  return peaks
}
