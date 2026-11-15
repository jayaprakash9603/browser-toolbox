import type { CaptionCue } from '../types'
import { blurRectAt, coverTime, fadeGain, outputSize, textAnim, zoomAt, zoomDrawRect } from './geometry'
import type { EditorClip, EditorProject } from './types'

export interface ComposeSources {
  videos: Map<string, HTMLVideoElement>
  images: Map<string, CanvasImageSource>
  captions?: CaptionCue[]
}

function sourceSize(source: CanvasImageSource, fallbackW: number, fallbackH: number): { w: number; h: number } {
  if (source instanceof HTMLVideoElement) {
    return { w: source.videoWidth || fallbackW, h: source.videoHeight || fallbackH }
  }
  if (source instanceof HTMLImageElement) {
    return { w: source.naturalWidth || fallbackW, h: source.naturalHeight || fallbackH }
  }
  if (source instanceof HTMLCanvasElement) {
    return { w: source.width || fallbackW, h: source.height || fallbackH }
  }
  return { w: fallbackW, h: fallbackH }
}

function applyOutputTransform(ctx: CanvasRenderingContext2D, project: EditorProject, width: number, height: number): void {
  ctx.translate(width / 2, height / 2)
  if (project.crop.flipH) ctx.scale(-1, 1)
  if (project.crop.flipV) ctx.scale(1, -1)
  ctx.rotate((project.crop.rotation * Math.PI) / 180)
  ctx.translate(-width / 2, -height / 2)
}

function pixelate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, intensity: number): void {
  const factor = Math.max(4, Math.round(intensity))
  const tmp = document.createElement('canvas')
  tmp.width = Math.max(1, Math.round(w / factor))
  tmp.height = Math.max(1, Math.round(h / factor))
  const tctx = tmp.getContext('2d')
  if (!tctx) return
  tctx.imageSmoothingEnabled = false
  tctx.drawImage(ctx.canvas, x, y, w, h, 0, 0, tmp.width, tmp.height)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(tmp, 0, 0, tmp.width, tmp.height, x, y, w, h)
  ctx.imageSmoothingEnabled = true
}

function gaussianBlur(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, px: number): void {
  const tmp = document.createElement('canvas')
  tmp.width = Math.max(1, Math.round(w))
  tmp.height = Math.max(1, Math.round(h))
  const tctx = tmp.getContext('2d')
  if (!tctx) return
  tctx.filter = `blur(${Math.max(1, px)}px)`
  tctx.drawImage(ctx.canvas, x, y, w, h, 0, 0, tmp.width, tmp.height)
  ctx.drawImage(tmp, 0, 0, tmp.width, tmp.height, x, y, w, h)
}

function drawBlur(ctx: CanvasRenderingContext2D, project: EditorProject, timeMs: number, width: number, height: number): void {
  for (const region of project.blurRegions) {
    if (!coverTime(region.startMs, region.endMs, timeMs)) continue
    const rect = blurRectAt(region, timeMs)
    const x = rect.x * width
    const y = rect.y * height
    const w = Math.max(2, rect.width * width)
    const h = Math.max(2, rect.height * height)
    if (region.mode === 'solid') {
      ctx.fillStyle = region.color || '#000000'
      ctx.fillRect(x, y, w, h)
    } else if (region.mode === 'pixelate') {
      pixelate(ctx, x, y, w, h, region.intensity)
    } else {
      gaussianBlur(ctx, x, y, w, h, region.mode === 'soft' ? region.intensity * 0.45 : region.intensity)
    }
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(' ')
    let line = ''
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line)
        line = word
      } else {
        line = next
      }
    }
    lines.push(line)
  }
  return lines
}

function drawTextClip(ctx: CanvasRenderingContext2D, clip: EditorClip, timeMs: number, width: number, height: number): void {
  const overlay = clip.text
  if (!overlay) return
  const anim = textAnim(overlay, clip, timeMs)
  const boxW = overlay.width * width
  const boxH = overlay.height * height
  const fontSize = Math.max(10, overlay.fontSize * height)
  ctx.save()
  ctx.globalAlpha = anim.opacity
  ctx.translate(overlay.x * width + anim.dx + boxW / 2, overlay.y * height + anim.dy + boxH / 2)
  ctx.rotate((overlay.rotation * Math.PI) / 180)
  ctx.scale(anim.scale, anim.scale)
  ctx.translate(-boxW / 2, -boxH / 2)
  if (overlay.backgroundEnabled) {
    ctx.fillStyle = overlay.backgroundColor
    ctx.fillRect(0, 0, boxW, boxH)
  }
  ctx.font = `${overlay.italic ? 'italic' : 'normal'} ${overlay.fontWeight} ${fontSize}px ${overlay.fontFamily}`
  ctx.textAlign = overlay.align
  ctx.textBaseline = 'top'
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${overlay.letterSpacing}px`
  const textX = overlay.align === 'center' ? boxW / 2 : overlay.align === 'right' ? boxW - 8 : 8
  if (overlay.shadowBlur > 0) {
    ctx.shadowColor = overlay.shadowColor
    ctx.shadowBlur = overlay.shadowBlur
  }
  const lines = wrapLines(ctx, overlay.content, Math.max(20, boxW - 16))
  lines.forEach((line, index) => {
    const ly = 8 + index * fontSize * overlay.lineHeight
    if (overlay.outlineWidth > 0) {
      ctx.lineWidth = overlay.outlineWidth * 2
      ctx.strokeStyle = overlay.outlineColor
      ctx.strokeText(line, textX, ly)
    }
    ctx.fillStyle = overlay.color
    ctx.fillText(line, textX, ly)
    if (overlay.underline) {
      const metrics = ctx.measureText(line)
      const underlineX =
        overlay.align === 'center' ? textX - metrics.width / 2 : overlay.align === 'right' ? textX - metrics.width : textX
      ctx.fillRect(underlineX, ly + fontSize, metrics.width, 2)
    }
  })
  ctx.restore()
}

function drawCaptions(ctx: CanvasRenderingContext2D, captions: CaptionCue[] | undefined, timeMs: number, width: number, height: number): void {
  if (!captions?.length) return
  const cue = captions.find((item) => timeMs >= item.startMs && timeMs < item.endMs)
  if (!cue) return
  ctx.save()
  ctx.font = `600 ${Math.max(14, height * 0.035)}px Inter, system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'bottom'
  const y = height * 0.92
  const textWidth = ctx.measureText(cue.text).width
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(width / 2 - textWidth / 2 - 12, y - 28, textWidth + 24, 32)
  ctx.fillStyle = '#fff'
  ctx.fillText(cue.text, width / 2, y)
  ctx.restore()
}

export function composeFrame(
  ctx: CanvasRenderingContext2D,
  project: EditorProject,
  timeMs: number,
  sources: ComposeSources,
): void {
  const { width, height } = outputSize(project)
  if (ctx.canvas.width !== width) ctx.canvas.width = width
  if (ctx.canvas.height !== height) ctx.canvas.height = height
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, width, height)
  ctx.save()
  applyOutputTransform(ctx, project, width, height)

  const zoom = zoomAt(project.zoomSegments, timeMs)
  const zoomRect = zoomDrawRect(width, height, zoom)
  ctx.beginPath()
  ctx.rect(0, 0, width, height)
  ctx.clip()
  ctx.translate(zoomRect.dx, zoomRect.dy)
  ctx.scale(zoomRect.dw / Math.max(1, width), zoomRect.dh / Math.max(1, height))

  const crop = project.crop.rect
  const visuals = project.clips
    .filter((clip) => (clip.kind === 'video' || clip.kind === 'image') && coverTime(clip.startMs, clip.endMs, timeMs))
    .sort((a, b) => a.startMs - b.startMs)

  for (const clip of visuals) {
    const key = clip.assetId ?? clip.id
    const source = (clip.kind === 'image' ? sources.images.get(key) : sources.videos.get(key) ?? sources.images.get(key)) as CanvasImageSource | undefined
    if (!source) continue
    const { w: sourceW, h: sourceH } = sourceSize(source, project.sourceWidth, project.sourceHeight)
    const sx = (crop.x + clip.crop.x * crop.width) * sourceW
    const sy = (crop.y + clip.crop.y * crop.height) * sourceH
    const sw = Math.max(1, clip.crop.width * crop.width * sourceW)
    const sh = Math.max(1, clip.crop.height * crop.height * sourceH)
    ctx.save()
    ctx.globalAlpha = clip.transform.opacity
    ctx.translate(width / 2 + clip.transform.x * width, height / 2 + clip.transform.y * height)
    ctx.rotate((clip.transform.rotation * Math.PI) / 180)
    if (clip.transform.flipH) ctx.scale(-1, 1)
    if (clip.transform.flipV) ctx.scale(1, -1)
    const scale = clip.transform.scale || 1
    ctx.drawImage(source, sx, sy, sw, sh, (-width / 2) * scale, (-height / 2) * scale, width * scale, height * scale)
    ctx.restore()
  }

  drawBlur(ctx, project, timeMs, width, height)
  ctx.restore()

  for (const clip of project.clips.filter((item) => item.kind === 'text' && coverTime(item.startMs, item.endMs, timeMs))) {
    drawTextClip(ctx, clip, timeMs, width, height)
  }
  drawCaptions(ctx, sources.captions, timeMs, width, height)
}

export function audioGainForClip(clip: EditorClip, timeMs: number): number {
  if (clip.kind === 'text' || clip.kind === 'image') return 0
  if (clip.kind === 'video' && !clip.audioLinked) return 0
  if (!coverTime(clip.startMs, clip.endMs, timeMs)) return 0
  return fadeGain(timeMs, clip.startMs, clip.endMs, clip.fadeInMs, clip.fadeOutMs, clip.volume, clip.muted)
}

