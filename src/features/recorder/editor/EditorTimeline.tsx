import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import {
  MinusIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RepeatIcon,
  ScissorsIcon,
  Trash2Icon,
  TypeIcon,
  VolumeXIcon,
} from 'lucide-react'

import { formatEditorClock } from '@/core/recorder/format'
import type { EditorClip, EditorProject } from '@/core/recorder/editor/types'
import { projectDuration } from '@/core/recorder/editor/model'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

interface EditorTimelineProps {
  project: EditorProject
  currentTimeMs: number
  playing: boolean
  selectedClipId: string | null
  timelineZoom: number
  waveforms: Record<string, number[]>
  splitEnabled: boolean
  detachEnabled: boolean
  deleteEnabled: boolean
  onPlayPause: () => void
  onSeek: (ms: number) => void
  onSelectClip: (id: string | null) => void
  onMoveClip: (id: string, startMs: number) => void
  onTrimClip: (id: string, startMs: number, endMs: number) => void
  onSplit: () => void
  onDetach: () => void
  onDelete: () => void
  onAddTitle: () => void
  onTranscript: () => void
  onTimelineZoom: (value: number) => void
  loop: boolean
  onToggleLoop: () => void
}

const TRACKS: { id: EditorClip['track']; label: string }[] = [
  { id: 'video', label: 'V' },
  { id: 'audio', label: 'A' },
  { id: 'text', label: 'T' },
]

function ticks(durationMs: number): number[] {
  const step = durationMs > 120_000 ? 10_000 : 5_000
  const values: number[] = []
  for (let t = 0; t <= durationMs + step; t += step) values.push(t)
  return values
}

function Waveform({ peaks, className }: { peaks?: number[]; className?: string }) {
  if (!peaks?.length) return <div className={cn('h-6 rounded bg-slate-700/80', className)} />
  return (
    <div className={cn('relative h-6 overflow-hidden rounded bg-slate-800', className)}>
      <div
        className="absolute inset-y-1 left-0 right-0 bg-sky-400/70"
        style={{
          clipPath: `polygon(${peaks
            .map((peak, index) => `${(index / (peaks.length - 1)) * 100}% ${50 - Math.max(3, peak * 46)}%`)
            .join(',')}, ${peaks
            .map((_, index) => `${(1 - index / (peaks.length - 1)) * 100}% ${50 + Math.max(3, peaks[peaks.length - 1 - index] * 46)}%`)
            .join(',')})`,
        }}
      />
    </div>
  )
}

export function EditorTimeline({
  project,
  currentTimeMs,
  playing,
  selectedClipId,
  timelineZoom,
  waveforms,
  splitEnabled,
  detachEnabled,
  deleteEnabled,
  onPlayPause,
  onSeek,
  onSelectClip,
  onMoveClip,
  onTrimClip,
  onSplit,
  onDetach,
  onDelete,
  onAddTitle,
  onTranscript,
  onTimelineZoom,
  loop,
  onToggleLoop,
}: EditorTimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: string; mode: 'move' | 'start' | 'end'; originX: number; start: number; end: number } | null>(null)
  const duration = Math.max(projectDuration(project), 1000)
  const pxPerMs = 0.04 + (timelineZoom / 100) * 0.18
  const width = Math.max(800, duration * pxPerMs + 48)

  const marks = useMemo(() => ticks(duration), [duration])

  const timeFromX = (clientX: number) => {
    const scroller = scrollRef.current
    if (!scroller) return 0
    const box = scroller.getBoundingClientRect()
    return Math.max(0, (clientX - box.left + scroller.scrollLeft - 8) / pxPerMs)
  }

  const onClipPointerDown = (event: ReactPointerEvent, clip: EditorClip, mode: 'move' | 'start' | 'end') => {
    event.stopPropagation()
    onSelectClip(clip.id)
    drag.current = { id: clip.id, mode, originX: event.clientX, start: clip.startMs, end: clip.endMs }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onClipPointerMove = (event: ReactPointerEvent) => {
    const current = drag.current
    if (!current) return
    const delta = (event.clientX - current.originX) / pxPerMs
    if (current.mode === 'move') onMoveClip(current.id, Math.max(0, current.start + delta))
    if (current.mode === 'start') onTrimClip(current.id, current.start + delta, current.end)
    if (current.mode === 'end') onTrimClip(current.id, current.start, current.end + delta)
  }

  const onClipPointerUp = () => {
    drag.current = null
  }

  return (
    <section className="z-20 flex shrink-0 select-none flex-col border-t border-slate-200 bg-white">
      <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4">
        <div className="flex items-center gap-5 text-sm font-medium">
          <button type="button" className="flex items-center gap-2 font-semibold text-slate-700 hover:text-slate-950" onClick={onTranscript} title="Clip details and properties">
            Details
          </button>
          <button type="button" className={cn('flex items-center gap-1.5', splitEnabled ? 'text-slate-700' : 'cursor-not-allowed text-slate-400')} disabled={!splitEnabled} onClick={onSplit}>
            <ScissorsIcon className="size-4" /> Split
          </button>
          <button type="button" className={cn('flex items-center gap-1.5', detachEnabled ? 'text-slate-700' : 'cursor-not-allowed text-slate-400')} disabled={!detachEnabled} onClick={onDetach}>
            <VolumeXIcon className="size-4" /> Detach Audio
          </button>
          <button type="button" className={cn('flex items-center gap-1.5', deleteEnabled ? 'text-slate-700 hover:text-red-600' : 'cursor-not-allowed text-slate-400')} disabled={!deleteEnabled} onClick={onDelete}>
            <Trash2Icon className="size-4" /> Delete
          </button>
        </div>
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon-xs" onClick={onPlayPause} title={playing ? 'Pause' : 'Play'}>
            {playing ? <PauseIcon className="size-4" /> : <PlayIcon className="size-4 fill-current" />}
          </Button>
          <div className="font-mono text-sm text-slate-700">
            {formatEditorClock(currentTimeMs)}
            <span className="mx-1 text-slate-400">/</span>
            <span className="text-slate-500">{formatEditorClock(duration)}</span>
          </div>
          <button
            type="button"
            aria-pressed={loop}
            aria-label="Loop playback"
            title="Loop playback"
            className={cn('rounded p-1', loop ? 'bg-blue-100 text-blue-700' : 'text-slate-500 hover:text-slate-800')}
            onClick={onToggleLoop}
          >
            <RepeatIcon className="size-4" />
          </button>
        </div>
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => onTimelineZoom(Math.max(1, timelineZoom - 8))} aria-label="Zoom out">
              <MinusIcon className="size-3.5 text-slate-500" />
            </button>
            <input
              type="range"
              min={1}
              max={100}
              value={timelineZoom}
              onChange={(event) => onTimelineZoom(Number(event.target.value))}
              className="h-1 w-24 cursor-pointer"
              aria-label="Zoom timeline"
            />
            <button type="button" onClick={() => onTimelineZoom(Math.min(100, timelineZoom + 8))} aria-label="Zoom in">
              <PlusIcon className="size-3.5 text-slate-500" />
            </button>
          </div>
          <button type="button" className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 hover:text-blue-600" onClick={onAddTitle}>
            <TypeIcon className="size-4" /> Add Title
          </button>
        </div>
      </div>
      <div ref={scrollRef} className="relative h-44 overflow-x-auto overflow-y-hidden bg-[#fafafa]" onPointerDown={(event) => onSeek(timeFromX(event.clientX))}>
        <div className="relative h-full" style={{ width }}>
          <div className="flex h-6 items-end border-b border-slate-300 px-2 font-mono text-[10px] text-slate-500">
            {marks.map((mark) => (
              <span key={mark} className="absolute" style={{ left: mark * pxPerMs + 8 }}>
                {formatEditorClock(mark)}
              </span>
            ))}
          </div>
          {TRACKS.map((track) => (
            <div key={track.id} className="relative h-9 border-b border-slate-100 px-2">
              {project.clips
                .filter((clip) => clip.track === track.id)
                .map((clip) => {
                  const selected = clip.id === selectedClipId
                  return (
                    <div
                      key={clip.id}
                      className={cn(
                        'absolute top-1 h-7 overflow-hidden rounded border bg-slate-900 text-[10px] text-white',
                        selected ? 'border-blue-500' : 'border-slate-500/60',
                      )}
                      style={{ left: clip.startMs * pxPerMs + 8, width: Math.max(16, (clip.endMs - clip.startMs) * pxPerMs) }}
                      onPointerDown={(event) => onClipPointerDown(event, clip, 'move')}
                      onPointerMove={onClipPointerMove}
                      onPointerUp={onClipPointerUp}
                    >
                      <div className="flex h-full items-center gap-1 px-2">
                        {(clip.kind === 'audio' || (clip.kind === 'video' && clip.audioLinked)) && (
                          <Waveform peaks={clip.assetId ? waveforms[clip.assetId] : undefined} className="min-w-0 flex-1" />
                        )}
                        <span className="truncate">{clip.name}</span>
                      </div>
                      <span
                        className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize bg-slate-300"
                        onPointerDown={(event) => onClipPointerDown(event, clip, 'start')}
                      />
                      <span
                        className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize bg-slate-300"
                        onPointerDown={(event) => onClipPointerDown(event, clip, 'end')}
                      />
                    </div>
                  )
                })}
            </div>
          ))}
          <div className="relative h-8 border-b border-slate-100 px-2">
            {project.zoomSegments.map((segment) => (
              <div
                key={segment.id}
                className="absolute top-1 h-6 rounded bg-violet-200 text-[10px] text-violet-900"
                style={{ left: segment.startMs * pxPerMs + 8, width: Math.max(12, (segment.endMs - segment.startMs) * pxPerMs) }}
              >
                <span className="px-1">Zoom {Math.round(segment.toScale * 100)}%</span>
              </div>
            ))}
            {project.blurRegions.map((region) => (
              <div
                key={region.id}
                className="absolute top-1 h-6 rounded bg-amber-200 text-[10px] text-amber-950"
                style={{ left: region.startMs * pxPerMs + 8, width: Math.max(12, (region.endMs - region.startMs) * pxPerMs) }}
              >
                <span className="px-1">Blur</span>
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-rose-500" style={{ left: currentTimeMs * pxPerMs + 8 }}>
            <div className="size-3 -translate-x-[5px] -translate-y-[2px] rotate-45 rounded-[1px] bg-rose-500" />
          </div>
        </div>
      </div>
    </section>
  )
}
