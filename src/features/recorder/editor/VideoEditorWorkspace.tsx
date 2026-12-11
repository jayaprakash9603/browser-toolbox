import {
  CropIcon,
  FilmIcon,
  InfoIcon,
  Redo2Icon,
  TypeIcon,
  Undo2Icon,
  Volume2Icon,
  ZoomInIcon,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  EDITOR_TOOLS,
  addAssetToTimeline,
  addBlurKeyframe,
  addBlurRegion,
  addTextClip,
  addZoomSegment,
  deleteBlurRegion,
  deleteClip,
  deleteZoomSegment,
  centerCrop,
  detachAudio,
  duplicateBlurRegion,
  duplicateClip,
  duplicateZoomSegment,
  flipProject,
  moveClip,
  removeAsset,
  replaceClip,
  resetCrop,
  rotateProject,
  setCropAspect,
  setCropRect,
  splitClip,
  trimClip,
  updateBlurRegion,
  updateZoomSegment,
  type CropAspect,
  type EditorClip,
  type EditorProject,
  type EditorTool,
  type TextPreset,
} from '@/core/recorder/editor'
import { DEFAULT_RECORDER_SETTINGS, loadRecorderSettings } from '@/core/recorder/settings'
import { notifyRecordingsChanged, patchRecording, saveMeta, writeRecordingBlob } from '@/core/recorder/store'
import { audioGainForClip } from '@/core/recorder/editor/compose'
import { exportProject } from '@/core/recorder/editor/export'
import type { RecordingMeta } from '@/core/recorder/types'
import { useRecordings } from '../useRecorder'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

import { EditorPreview } from './EditorPreview'
import { EditorTimeline } from './EditorTimeline'
import { EditorToolPanel } from './EditorToolPanel'
import { useEditorSession } from './useEditorSession'

interface VideoEditorWorkspaceProps {
  recording: RecordingMeta
  onClose: () => void
}

const TOOL_ICONS: Record<EditorTool, ReactNode> = {
  media: <FilmIcon className="size-6" />,
  text: <TypeIcon className="size-6" />,
  zoom: <ZoomInIcon className="size-6" />,
  blur: (
    <svg viewBox="0 0 24 24" className="size-6 fill-current">
      {Array.from({ length: 9 }, (_, index) => (
        <circle key={index} cx={6 + (index % 3) * 6} cy={6 + Math.floor(index / 3) * 6} r="1.5" />
      ))}
    </svg>
  ),
  crop: <CropIcon className="size-6" />,
  audio: <Volume2Icon className="size-6" />,
  details: <InfoIcon className="size-6" />,
}

const PRIMARY_CLIP_ID = 'clip-video-primary'
const FRAME_MS = 1000 / 30

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

export function VideoEditorWorkspace({ recording, onClose }: VideoEditorWorkspaceProps) {
  const { t } = useTranslation()
  const { recordings } = useRecordings()
  const session = useEditorSession(recording)
  const [tool, setTool] = useState<EditorTool | null>('media')
  const [selectedClipId, setSelectedClipId] = useState<string | null>(PRIMARY_CLIP_ID)
  const [loop, setLoop] = useState(false)
  const [selectedZoomId, setSelectedZoomId] = useState<string | null>(null)
  const [selectedBlurId, setSelectedBlurId] = useState<string | null>(null)
  const [currentTimeMs, setCurrentTimeMs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [timelineZoom, setTimelineZoom] = useState(35)
  const [mediaQuery, setMediaQuery] = useState('')
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const abortRef = useRef<AbortController | null>(null)
  const timeRef = useRef(0)
  const project = session.project

  const seekVideo = useCallback(
    (ms: number) => {
      const target = Math.min(session.durationMs, Math.max(0, ms))
      timeRef.current = target
      setCurrentTimeMs(target)
      for (const clip of project.clips) {
        if (clip.kind !== 'video' && clip.kind !== 'audio') continue
        const el = clip.assetId ? session.getSources().videos.get(clip.assetId) : undefined
        if (!el || target < clip.startMs || target >= clip.endMs) continue
        const source = (clip.sourceInMs + (target - clip.startMs) * (clip.speed || 1)) / 1000
        if (Math.abs(el.currentTime - source) > 0.08) el.currentTime = Math.max(0, source)
      }
    },
    [project.clips, session],
  )

  useEffect(() => {
    timeRef.current = currentTimeMs
  }, [currentTimeMs])

  useEffect(() => {
    if (!playing) {
      session.getSources().videos.forEach((video) => video.pause())
      return
    }
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const next = timeRef.current + (now - last)
      last = now
      if (next >= session.durationMs) {
        if (loop) {
          timeRef.current = 0
          setCurrentTimeMs(0)
          last = now
          frame = requestAnimationFrame(tick)
          return
        }
        timeRef.current = session.durationMs
        setCurrentTimeMs(session.durationMs)
        setPlaying(false)
        return
      }
      timeRef.current = next
      setCurrentTimeMs(next)
      for (const clip of project.clips) {
        if (clip.kind !== 'video' && clip.kind !== 'audio') continue
        const el = clip.assetId ? session.getSources().videos.get(clip.assetId) : undefined
        if (!el) continue
        if (next >= clip.startMs && next < clip.endMs) {
          const source = (clip.sourceInMs + (next - clip.startMs) * (clip.speed || 1)) / 1000
          if (clip.assetId) session.setClipGain(clip.assetId, audioGainForClip(clip, next))
          if (el.paused) void el.play().catch(() => undefined)
          if (Math.abs(el.currentTime - source) > 0.3) el.currentTime = Math.max(0, source)
        } else {
          if (clip.assetId) session.setClipGain(clip.assetId, 0)
          if (!el.paused) el.pause()
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, loop, project.clips, session])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return
      const modifier = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (modifier && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) session.redo()
        else session.undo()
      } else if (modifier && key === 'y') {
        event.preventDefault()
        session.redo()
      } else if (modifier && key === 's') {
        event.preventDefault()
        void saveChanges()
      } else if (modifier && key === 'd') {
        event.preventDefault()
        if (selectedClipId) session.commit(duplicateClip(project, selectedClipId))
      } else if (modifier) {
        return
      } else if (event.code === 'Space') {
        event.preventDefault()
        setPlaying((value) => !value)
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const direction = event.key === 'ArrowLeft' ? -1 : 1
        seekVideo(timeRef.current + direction * (event.shiftKey ? 1000 : FRAME_MS))
      } else if (event.key === 'Home') {
        event.preventDefault()
        seekVideo(0)
      } else if (event.key === 'End') {
        event.preventDefault()
        seekVideo(session.durationMs)
      } else if (key === 's') {
        if (selectedClipId) session.commit(splitClip(project, selectedClipId, timeRef.current))
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        if (selectedClipId && selectedClipId !== PRIMARY_CLIP_ID) session.commit(deleteClip(project, selectedClipId))
      } else if (event.key === 'Escape') {
        setSelectedClipId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [project, selectedClipId, session, seekVideo])

  const { dirty, save } = session
  useEffect(() => {
    if (!dirty) return
    const timer = window.setTimeout(() => {
      void save()
    }, 900)
    return () => window.clearTimeout(timer)
  }, [dirty, save, project])

  const selected = project.clips.find((clip) => clip.id === selectedClipId)

  const patchProject = (patch: Partial<EditorProject>) => session.commit({ ...project, ...patch, updatedAt: Date.now() })
  const patchClip = (id: string, patch: Partial<EditorClip>) => session.commit(replaceClip(project, id, patch))
  const patchText = (id: string, patch: Partial<NonNullable<EditorClip['text']>>) => {
    const clip = project.clips.find((item) => item.id === id)
    if (!clip?.text) return
    session.commit(replaceClip(project, id, { text: { ...clip.text, ...patch } }))
  }

  const toggleTool = (next: EditorTool) => setTool((current) => (current === next ? null : next))

  const exportEdit = async () => {
    setExporting(true)
    setProgress(0)
    session.setError('')
    abortRef.current = new AbortController()
    try {
      const blob = await exportProject(project, session.getSources(), {
        captions: recording.captions,
        includeAudio: !project.exportWithoutAudio,
        mixStream: session.getMixStream(),
        onAudioGain: session.setClipGain,
        onProgress: setProgress,
        signal: abortRef.current.signal,
      })
      const copy: RecordingMeta = {
        ...recording,
        id: crypto.randomUUID(),
        name: `${project.title || recording.name} edit`,
        createdAt: Date.now(),
        durationMs: session.durationMs,
        size: blob.size,
        mimeType: blob.type || recording.mimeType,
        description: project.description,
        tags: project.tags,
      }
      await writeRecordingBlob(copy.id, blob)
      await saveMeta(copy)
      notifyRecordingsChanged()
      await session.save()
    } catch (err) {
      if ((err as DOMException).name !== 'AbortError') session.setError(err instanceof Error ? err.message : String(err))
    } finally {
      setExporting(false)
    }
  }

  const saveChanges = async () => {
    await session.save()
    await patchRecording(recording.id, {
      name: project.title || recording.name,
      description: project.description,
      tags: project.tags,
    })
    notifyRecordingsChanged()
  }

  const startRecord = async () => {
    const settings = await loadRecorderSettings()
    await chrome.runtime.sendMessage({
      type: 'RECORDER_START',
      source: settings.defaultSource ?? DEFAULT_RECORDER_SETTINGS.defaultSource,
      settings,
    })
    onClose()
  }

  const bindSources = (
    <>
      {project.assets.map((asset) =>
        asset.kind === 'image' ? (
          <img key={asset.id} ref={(el) => session.bindImage(asset.id, el)} src={session.urls[asset.id]} alt="" className="hidden" />
        ) : (
          <video
            key={asset.id}
            ref={(el) => session.bindVideo(asset.id, el)}
            src={session.urls[asset.id]}
            className="hidden"
            playsInline
            preload="auto"
            onLoadedMetadata={(event) => {
              const video = event.currentTarget
              if (asset.id === 'primary' && (!project.sourceWidth || project.sourceWidth === 1280)) {
                session.replaceSilent({
                  ...project,
                  sourceWidth: video.videoWidth || project.sourceWidth,
                  sourceHeight: video.videoHeight || project.sourceHeight,
                })
              }
            }}
          />
        ),
      )}
    </>
  )

  return (
    <div className="fixed inset-0 z-50 flex h-screen flex-col overflow-hidden bg-[#f1f3f5] font-sans text-slate-800">
      {bindSources}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" className="text-lg font-bold tracking-tight text-slate-800 hover:text-slate-950" onClick={onClose}>
            {t('recorder.studio.edit')}
          </button>
          <span className="font-normal text-slate-400">›</span>
          <span className="truncate">{project.title || recording.name}</span>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon-xs" disabled={!session.canUndo} onClick={session.undo} title={t('recorder.studio.undo')}>
            <Undo2Icon className="size-4" />
          </Button>
          <Button variant="ghost" size="icon-xs" disabled={!session.canRedo} onClick={session.redo} title={t('recorder.studio.redo')}>
            <Redo2Icon className="size-4" />
          </Button>
          <div className="inline-flex overflow-hidden rounded-full shadow-sm">
            <button
              type="button"
              className="bg-green-500 px-5 py-2 text-sm font-semibold text-white hover:bg-green-600"
              onClick={() => void saveChanges()}
            >
              {t('recorder.studio.save')}
            </button>
            <button
              type="button"
              className="border-l border-green-600/40 bg-green-500 px-3 py-2 text-sm font-semibold text-white hover:bg-green-600"
              onClick={() => void exportEdit()}
              title={t('recorder.studio.export')}
            >
              {t('recorder.studio.export')}
            </button>
          </div>
        </div>
      </header>
      <main className="flex min-h-0 flex-1 overflow-hidden bg-[#e9ecef]">
        <nav className="z-20 flex w-20 shrink-0 flex-col items-center overflow-y-auto border-r border-slate-200 bg-white py-2">
          {EDITOR_TOOLS.map((item) => (
            <button
              key={item}
              type="button"
              className={cn(
                'relative flex w-full flex-col items-center py-3 text-xs font-medium',
                tool === item ? 'bg-slate-100 text-slate-900' : 'text-slate-700 hover:bg-slate-50',
              )}
              onClick={() => toggleTool(item)}
            >
              {tool === item && <span className="absolute top-1/2 left-0 h-8 w-1 -translate-y-1/2 rounded-r bg-blue-600" />}
              {TOOL_ICONS[item]}
              <span className="mt-1">{t(`recorder.studio.${item}`)}</span>
            </button>
          ))}
        </nav>
        <EditorPreview
          project={project}
          timeMs={currentTimeMs}
          getSources={session.getSources}
          sourceVersion={Object.keys(session.urls).join('|')}
          tool={tool}
          selectedClipId={selectedClipId}
          selectedBlurId={selectedBlurId}
          onSelectClip={setSelectedClipId}
          onSelectBlur={setSelectedBlurId}
          onChangeText={(id, patch) => {
            const clip = project.clips.find((item) => item.id === id)
            if (!clip?.text) return
            session.replaceSilent(replaceClip(project, id, { text: { ...clip.text, ...patch } }))
          }}
          onChangeBlur={(id, rect) => session.replaceSilent(updateBlurRegion(project, id, { rect }))}
          onCreateBlur={(rect) => {
            const next = addBlurRegion(project, { startMs: currentTimeMs, endMs: Math.min(session.durationMs, currentTimeMs + 4000), rect })
            session.commit(next)
            setSelectedBlurId(next.blurRegions[next.blurRegions.length - 1]?.id ?? null)
          }}
          onChangeZoomFocus={(x, y) => {
            const active = project.zoomSegments.find((segment) => currentTimeMs >= segment.startMs && currentTimeMs < segment.endMs)
            if (active) session.replaceSilent(updateZoomSegment(project, active.id, { toX: x, toY: y }))
          }}
          onChangeCrop={(rect) => session.replaceSilent(setCropRect(project, rect))}
        />
        {tool && (
          <EditorToolPanel
            tool={tool}
            project={project}
            recordings={recordings}
            selectedClipId={selectedClipId}
            selectedZoomId={selectedZoomId}
            selectedBlurId={selectedBlurId}
            currentTimeMs={currentTimeMs}
            mediaQuery={mediaQuery}
            onMediaQuery={setMediaQuery}
            onImportFiles={(files) => void session.importFiles(files)}
            onImportRecording={(item) => void session.importLibraryRecording(item)}
            onAddToTimeline={(assetId) => session.commit(addAssetToTimeline(project, assetId, currentTimeMs))}
            onRemoveAsset={(assetId) => session.commit(removeAsset(project, assetId))}
            onSelectClip={setSelectedClipId}
            onSelectZoom={setSelectedZoomId}
            onSelectBlur={setSelectedBlurId}
            onAddText={(preset: TextPreset) => {
              const next = addTextClip(project, preset, currentTimeMs)
              session.commit(next)
              setSelectedClipId(next.clips[next.clips.length - 1]?.id ?? null)
              setTool('text')
            }}
            onPatchClip={patchClip}
            onPatchText={patchText}
            onAddZoom={() => {
              const next = addZoomSegment(project, {
                startMs: currentTimeMs,
                endMs: Math.min(session.durationMs, currentTimeMs + 2500),
                fromScale: 1,
                toScale: 1.6,
                fromX: 0.5,
                fromY: 0.5,
                toX: 0.5,
                toY: 0.5,
                transitionMs: 400,
              })
              session.commit(next)
              setSelectedZoomId(next.zoomSegments[next.zoomSegments.length - 1]?.id ?? null)
            }}
            onPatchZoom={(id, patch) => session.commit(updateZoomSegment(project, id, patch))}
            onDeleteZoom={(id) => session.commit(deleteZoomSegment(project, id))}
            onDuplicateZoom={(id) => session.commit(duplicateZoomSegment(project, id))}
            onAddBlur={() => {
              const next = addBlurRegion(project, {
                startMs: currentTimeMs,
                endMs: Math.min(session.durationMs, currentTimeMs + 4000),
                rect: { x: 0.3, y: 0.3, width: 0.3, height: 0.2 },
              })
              session.commit(next)
              setSelectedBlurId(next.blurRegions[next.blurRegions.length - 1]?.id ?? null)
            }}
            onPatchBlur={(id, patch) => session.commit(updateBlurRegion(project, id, patch))}
            onDeleteBlur={(id) => session.commit(deleteBlurRegion(project, id))}
            onDuplicateBlur={(id) => session.commit(duplicateBlurRegion(project, id))}
            onKeyframeBlur={(id) => {
              const region = project.blurRegions.find((item) => item.id === id)
              if (region) session.commit(addBlurKeyframe(project, id, currentTimeMs, region.rect))
            }}
            onCropAspect={(aspect: CropAspect) => session.commit(setCropAspect(project, aspect))}
            onCropRect={(key, value) => session.commit(setCropRect(project, { ...project.crop.rect, [key]: value }))}
            onRotate={(deg) => session.commit(rotateProject(project, deg))}
            onFlip={(axis) => session.commit(flipProject(project, axis))}
            onCenterCrop={() => session.commit(centerCrop(project))}
            onResetCrop={() => session.commit(resetCrop(project))}
            onDuplicateClip={(id) => session.commit(duplicateClip(project, id))}
            onDeleteClip={(id) => session.commit(deleteClip(project, id))}
            onPatchProject={patchProject}
            onRecordVideo={() => void startRecord()}
            onClosePanel={() => setTool(null)}
          />
        )}
      </main>
      <EditorTimeline
        project={project}
        currentTimeMs={currentTimeMs}
        playing={playing}
        selectedClipId={selectedClipId}
        timelineZoom={timelineZoom}
        waveforms={session.waveforms}
        splitEnabled={Boolean(selected && currentTimeMs > selected.startMs + 120 && currentTimeMs < selected.endMs - 120)}
        detachEnabled={selected?.kind === 'video' && selected.audioLinked}
        deleteEnabled={Boolean(selected && selected.id !== 'clip-video-primary')}
        onPlayPause={() => setPlaying((value) => !value)}
        onSeek={seekVideo}
        onSelectClip={setSelectedClipId}
        onMoveClip={(id, start) => session.replaceSilent(moveClip(project, id, start))}
        onTrimClip={(id, start, end) => session.replaceSilent(trimClip(project, id, start, end))}
        onSplit={() => selectedClipId && session.commit(splitClip(project, selectedClipId, currentTimeMs))}
        onDetach={() => selectedClipId && session.commit(detachAudio(project, selectedClipId))}
        onDelete={() => selectedClipId && session.commit(deleteClip(project, selectedClipId))}
        onAddTitle={() => {
          const next = addTextClip(project, 'title', currentTimeMs)
          session.commit(next)
          setSelectedClipId(next.clips[next.clips.length - 1]?.id ?? null)
          setTool('text')
        }}
        onTranscript={() => setTool('details')}
        onTimelineZoom={setTimelineZoom}
        loop={loop}
        onToggleLoop={() => setLoop((value) => !value)}
      />
      {(exporting || session.error) && (
        <div className="absolute right-4 bottom-40 z-40 rounded-lg border bg-white px-3 py-2 text-sm shadow">
          {exporting && (
            <p>
              {t('recorder.editor.working')} {Math.round(progress * 100)}%
              <button type="button" className="ml-2 text-blue-600" onClick={() => abortRef.current?.abort()}>
                {t('common.cancel')}
              </button>
            </p>
          )}
          {session.error && <p className="text-destructive">{session.error}</p>}
        </div>
      )}
    </div>
  )
}
