import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import { composeFrame, type ComposeSources } from '@/core/recorder/editor/compose'
import { blurRectAt, clampRect, outputSize, zoomAt } from '@/core/recorder/editor/geometry'
import type { EditorClip, EditorProject, EditorTool, NormalizedRect } from '@/core/recorder/editor/types'
import { cn } from '@/shared/utils/cn'

interface EditorPreviewProps {
  project: EditorProject
  timeMs: number
  getSources: () => ComposeSources
  sourceVersion: string
  tool: EditorTool | null
  selectedClipId: string | null
  selectedBlurId: string | null
  onSelectClip: (id: string | null) => void
  onSelectBlur: (id: string | null) => void
  onChangeText: (clipId: string, patch: Partial<NonNullable<EditorClip['text']>>) => void
  onChangeBlur: (id: string, rect: NormalizedRect) => void
  onCreateBlur: (rect: NormalizedRect) => void
  onChangeZoomFocus: (x: number, y: number) => void
  onChangeCrop: (rect: NormalizedRect) => void
}

function localPoint(event: ReactPointerEvent<HTMLDivElement>, el: HTMLDivElement): { x: number; y: number } {
  const box = el.getBoundingClientRect()
  return {
    x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
    y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)),
  }
}

export function EditorPreview({
  project,
  timeMs,
  getSources,
  sourceVersion,
  tool,
  selectedClipId,
  selectedBlurId,
  onSelectClip,
  onSelectBlur,
  onChangeText,
  onChangeBlur,
  onCreateBlur,
  onChangeZoomFocus,
  onChangeCrop,
}: EditorPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ kind: 'text' | 'resize-text' | 'blur' | 'create-blur' | 'crop' | 'zoom'; id?: string; ox: number; oy: number; start: NormalizedRect } | null>(null)
  const [creating, setCreating] = useState<NormalizedRect | null>(null)
  const size = outputSize(project)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    composeFrame(ctx, project, timeMs, getSources())
  }, [project, timeMs, getSources, sourceVersion, size.width, size.height])

  const textClips = project.clips.filter((clip) => clip.kind === 'text' && timeMs >= clip.startMs && timeMs < clip.endMs)
  const blurRegions = project.blurRegions.filter((region) => timeMs >= region.startMs && timeMs < region.endMs)
  const zoom = zoomAt(project.zoomSegments, timeMs)

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current
    if (!stage) return
    const point = localPoint(event, stage)
    if (tool === 'zoom') {
      drag.current = { kind: 'zoom', ox: point.x, oy: point.y, start: { x: 0, y: 0, width: 1, height: 1 } }
      onChangeZoomFocus(point.x, point.y)
      stage.setPointerCapture(event.pointerId)
      return
    }
    if (tool === 'blur') {
      const hit = [...blurRegions].reverse().find((region) => {
        const rect = blurRectAt(region, timeMs)
        return point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height
      })
      if (hit) {
        const rect = blurRectAt(hit, timeMs)
        drag.current = { kind: 'blur', id: hit.id, ox: point.x - rect.x, oy: point.y - rect.y, start: rect }
        onSelectBlur(hit.id)
      } else {
        drag.current = { kind: 'create-blur', ox: point.x, oy: point.y, start: { x: point.x, y: point.y, width: 0, height: 0 } }
        setCreating({ x: point.x, y: point.y, width: 0, height: 0 })
      }
      stage.setPointerCapture(event.pointerId)
      return
    }
    if (tool === 'crop') {
      drag.current = { kind: 'crop', ox: point.x, oy: point.y, start: project.crop.rect }
      stage.setPointerCapture(event.pointerId)
      return
    }
    if (tool === 'text') {
      const hit = [...textClips].reverse().find((clip) => {
        const text = clip.text
        if (!text) return false
        return point.x >= text.x && point.x <= text.x + text.width && point.y >= text.y && point.y <= text.y + text.height
      })
      onSelectClip(hit?.id ?? null)
      if (hit?.text) {
        drag.current = { kind: 'text', id: hit.id, ox: point.x - hit.text.x, oy: point.y - hit.text.y, start: { x: hit.text.x, y: hit.text.y, width: hit.text.width, height: hit.text.height } }
        stage.setPointerCapture(event.pointerId)
      }
    }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current
    const current = drag.current
    if (!stage || !current) return
    const point = localPoint(event, stage)
    if (current.kind === 'zoom') {
      onChangeZoomFocus(point.x, point.y)
      return
    }
    if (current.kind === 'text' && current.id) {
      onChangeText(current.id, { x: Math.min(0.95, Math.max(0, point.x - current.ox)), y: Math.min(0.95, Math.max(0, point.y - current.oy)) })
      return
    }
    if (current.kind === 'resize-text' && current.id) {
      onChangeText(current.id, {
        width: Math.max(0.08, point.x - current.start.x),
        height: Math.max(0.06, point.y - current.start.y),
      })
      return
    }
    if (current.kind === 'blur' && current.id) {
      onChangeBlur(current.id, clampRect({ ...current.start, x: point.x - current.ox, y: point.y - current.oy }))
      return
    }
    if (current.kind === 'create-blur') {
      const x = Math.min(current.ox, point.x)
      const y = Math.min(current.oy, point.y)
      setCreating(clampRect({ x, y, width: Math.abs(point.x - current.ox), height: Math.abs(point.y - current.oy) }))
      return
    }
    if (current.kind === 'crop') {
      const x = Math.min(current.ox, point.x)
      const y = Math.min(current.oy, point.y)
      onChangeCrop(clampRect({ x, y, width: Math.abs(point.x - current.ox), height: Math.abs(point.y - current.oy) }))
    }
  }

  const onPointerUp = () => {
    if (drag.current?.kind === 'create-blur' && creating && creating.width > 0.03 && creating.height > 0.03) {
      onCreateBlur(creating)
    }
    drag.current = null
    setCreating(null)
  }

  return (
    <div className="flex h-full min-w-0 flex-1 items-center justify-center p-4">
      <div
        ref={stageRef}
        className="relative max-h-full max-w-[1040px] overflow-hidden rounded-lg border border-black/40 bg-black shadow-2xl"
        style={{ aspectRatio: `${Math.max(1, size.width)} / ${Math.max(1, size.height)}`, width: '100%' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <canvas ref={canvasRef} className="h-full w-full" />
        {tool === 'text' &&
          textClips.map((clip) => {
            const text = clip.text
            if (!text) return null
            const selected = clip.id === selectedClipId
            return (
              <div
                key={clip.id}
                className={cn('absolute cursor-move', selected ? 'ring-2 ring-sky-400' : 'ring-1 ring-white/30')}
                style={{
                  left: `${text.x * 100}%`,
                  top: `${text.y * 100}%`,
                  width: `${text.width * 100}%`,
                  height: `${text.height * 100}%`,
                  transform: `rotate(${text.rotation}deg)`,
                }}
              >
                {selected && (
                  <span
                    className="absolute -right-1 -bottom-1 size-3 cursor-nwse-resize rounded-sm bg-sky-400"
                    onPointerDown={(event) => {
                      event.stopPropagation()
                      drag.current = {
                        kind: 'resize-text',
                        id: clip.id,
                        ox: 0,
                        oy: 0,
                        start: { x: text.x, y: text.y, width: text.width, height: text.height },
                      }
                      stageRef.current?.setPointerCapture(event.pointerId)
                    }}
                  />
                )}
              </div>
            )
          })}
        {(tool === 'blur' || creating) &&
          blurRegions.map((region) => {
            const rect = blurRectAt(region, timeMs)
            return (
              <div
                key={region.id}
                className={cn('absolute border-2 border-amber-400/90 bg-amber-400/10', region.id === selectedBlurId && 'ring-2 ring-white')}
                style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.width * 100}%`, height: `${rect.height * 100}%` }}
              />
            )
          })}
        {creating && (
          <div
            className="absolute border-2 border-dashed border-amber-300 bg-amber-300/10"
            style={{ left: `${creating.x * 100}%`, top: `${creating.y * 100}%`, width: `${creating.width * 100}%`, height: `${creating.height * 100}%` }}
          />
        )}
        {tool === 'zoom' && (
          <div
            className="pointer-events-none absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-rose-400"
            style={{ left: `${zoom.x * 100}%`, top: `${zoom.y * 100}%` }}
          />
        )}
        {tool === 'crop' && (
          <>
            <div className="pointer-events-none absolute inset-0 bg-black/40" />
            <div
              className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
              style={{
                left: `${project.crop.rect.x * 100}%`,
                top: `${project.crop.rect.y * 100}%`,
                width: `${project.crop.rect.width * 100}%`,
                height: `${project.crop.rect.height * 100}%`,
              }}
            />
          </>
        )}
      </div>
    </div>
  )
}
