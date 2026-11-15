import { FilmIcon, ImageIcon, MusicIcon, PlusIcon, Trash2Icon, VideoIcon } from 'lucide-react'
import { useMemo, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { formatBytes, formatEditorClock } from '@/core/recorder/format'
import {
  BLUR_MODES,
  TEXT_FONTS,
  UNKNOWN_META,
  type BlurMode,
  type CropAspect,
  type EditorAsset,
  type EditorClip,
  type EditorProject,
  type EditorTool,
  type TextPreset,
} from '@/core/recorder/editor'
import { clipDetails, detailsFromAsset, inspectImageTransparency, projectDetails } from '@/core/recorder/editor/metadata'
import type { RecordingMeta } from '@/core/recorder/types'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select'
import { Slider } from '@/shared/components/ui/slider'
import { Switch } from '@/shared/components/ui/switch'
import { Textarea } from '@/shared/components/ui/textarea'

interface EditorToolPanelProps {
  tool: EditorTool
  project: EditorProject
  recordings: RecordingMeta[]
  selectedClipId: string | null
  selectedZoomId: string | null
  selectedBlurId: string | null
  currentTimeMs: number
  mediaQuery: string
  onMediaQuery: (value: string) => void
  onImportFiles: (files: FileList | File[]) => void
  onImportRecording: (item: RecordingMeta) => void
  onAddToTimeline: (assetId: string) => void
  onRemoveAsset: (assetId: string) => void
  onSelectClip: (id: string | null) => void
  onSelectZoom: (id: string | null) => void
  onSelectBlur: (id: string | null) => void
  onAddText: (preset: TextPreset) => void
  onPatchClip: (id: string, patch: Partial<EditorClip>) => void
  onPatchText: (id: string, patch: Partial<NonNullable<EditorClip['text']>>) => void
  onAddZoom: () => void
  onPatchZoom: (id: string, patch: Record<string, number>) => void
  onDeleteZoom: (id: string) => void
  onDuplicateZoom: (id: string) => void
  onAddBlur: () => void
  onPatchBlur: (id: string, patch: Record<string, unknown>) => void
  onDeleteBlur: (id: string) => void
  onDuplicateBlur: (id: string) => void
  onKeyframeBlur: (id: string) => void
  onCropAspect: (aspect: CropAspect) => void
  onCropRect: (key: 'x' | 'y' | 'width' | 'height', value: number) => void
  onRotate: (deg: 90 | 180 | 270) => void
  onFlip: (axis: 'h' | 'v') => void
  onCenterCrop: () => void
  onResetCrop: () => void
  onDuplicateClip: (id: string) => void
  onDeleteClip: (id: string) => void
  onPatchProject: (patch: Partial<EditorProject>) => void
  onRecordVideo: () => void
  onClosePanel: () => void
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="text-slate-600">{label}</span>
      {children}
    </label>
  )
}

function assetIcon(kind: EditorAsset['kind']) {
  if (kind === 'audio') return <MusicIcon className="size-4 text-slate-400" />
  if (kind === 'image' || kind === 'gif') return <ImageIcon className="size-4 text-slate-400" />
  return <FilmIcon className="size-4 text-slate-400" />
}

export function EditorToolPanel(props: EditorToolPanelProps) {
  const { t } = useTranslation()
  const titles: Record<EditorTool, { title: string; subtitle: string }> = {
    media: { title: t('recorder.studio.media'), subtitle: t('recorder.studio.mediaHint') },
    text: { title: t('recorder.studio.text'), subtitle: t('recorder.studio.textHint') },
    zoom: { title: t('recorder.studio.zoom'), subtitle: t('recorder.studio.zoomHint') },
    blur: { title: t('recorder.studio.blur'), subtitle: t('recorder.studio.blurHint') },
    crop: { title: t('recorder.studio.crop'), subtitle: t('recorder.studio.cropHint') },
    audio: { title: t('recorder.studio.audio'), subtitle: t('recorder.studio.audioHint') },
    details: { title: t('recorder.studio.details'), subtitle: t('recorder.studio.detailsHint') },
  }
  const copy = titles[props.tool]
  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-slate-200 bg-white" data-purpose="sidebar-media">
      <div className="flex items-start justify-between p-6 pb-4">
        <div>
          <h2 className="text-2xl font-bold leading-tight text-slate-900">{copy.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{copy.subtitle}</p>
        </div>
        <button type="button" className="rounded-md p-1 text-slate-400 hover:text-slate-700" onClick={props.onClosePanel} aria-label={t('recorder.studio.closePanel')}>
          ×
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        {props.tool === 'media' && <MediaPanel {...props} />}
        {props.tool === 'text' && <TextPanel {...props} />}
        {props.tool === 'zoom' && <ZoomPanel {...props} />}
        {props.tool === 'blur' && <BlurPanel {...props} />}
        {props.tool === 'crop' && <CropPanel {...props} />}
        {props.tool === 'audio' && <AudioPanel {...props} />}
        {props.tool === 'details' && <DetailsPanel {...props} />}
      </div>
    </aside>
  )
}

function MediaPanel(props: EditorToolPanelProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const items = props.project.assets.filter((asset) => {
    const q = props.mediaQuery.trim().toLowerCase()
    if (!q) return true
    return `${asset.name} ${asset.kind} ${asset.mimeType}`.toLowerCase().includes(q)
  })
  const library = props.recordings.filter((item) => item.id !== props.project.recordingId)

  return (
    <div
      className="space-y-4"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        if (event.dataTransfer.files.length) props.onImportFiles(event.dataTransfer.files)
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/*,audio/*,image/*,.gif"
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) props.onImportFiles(event.target.files)
          event.currentTarget.value = ''
        }}
      />
      <Button className="w-full rounded-full bg-blue-600 hover:bg-blue-700" onClick={() => inputRef.current?.click()}>
        {t('recorder.studio.addMedia')}
      </Button>
      <Button variant="outline" className="w-full rounded-full border-blue-600 text-blue-600" onClick={props.onRecordVideo}>
        <VideoIcon className="size-4" />
        {t('recorder.studio.recordVideo')}
      </Button>
      <Input value={props.mediaQuery} onChange={(event) => props.onMediaQuery(event.target.value)} placeholder={t('recorder.studio.searchMedia')} />
      <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">{t('recorder.studio.projectAssets')}</p>
      <div className="space-y-2">
        {items.map((asset) => (
          <div key={asset.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-2">
            <div className="flex size-10 items-center justify-center rounded bg-slate-900">{assetIcon(asset.kind)}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{asset.name}</p>
              <p className="text-[10px] text-slate-400">
                {asset.kind} · {asset.durationMs ? formatEditorClock(asset.durationMs) : '—'} · {formatBytes(asset.size)}
              </p>
            </div>
            <Button size="xs" variant="outline" onClick={() => props.onAddToTimeline(asset.id)}>
              {t('recorder.studio.addToTimeline')}
            </Button>
            {asset.id !== 'primary' && (
              <Button size="icon-xs" variant="ghost" onClick={() => props.onRemoveAsset(asset.id)} aria-label={t('common.delete')}>
                <Trash2Icon className="size-3.5" />
              </Button>
            )}
          </div>
        ))}
      </div>
      {library.length > 0 && (
        <>
          <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">{t('recorder.studio.library')}</p>
          <div className="space-y-2">
            {library.map((item) => (
              <button
                key={item.id}
                type="button"
                className="flex w-full items-center gap-3 rounded-lg border p-2 text-left hover:bg-slate-50"
                onClick={() => props.onImportRecording(item)}
              >
                <FilmIcon className="size-4 text-slate-400" />
                <span className="truncate text-xs">{item.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function TextPanel(props: EditorToolPanelProps) {
  const { t } = useTranslation()
  const clip = props.project.clips.find((item) => item.id === props.selectedClipId && item.kind === 'text')
  const presets: { id: TextPreset; label: string }[] = [
    { id: 'title', label: t('recorder.studio.textTitle') },
    { id: 'subtitle', label: t('recorder.studio.textSubtitle') },
    { id: 'body', label: t('recorder.studio.textBody') },
    { id: 'custom', label: t('recorder.studio.textCustom') },
    { id: 'lower-third', label: t('recorder.studio.textLowerThird') },
  ]
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {presets.map((preset) => (
          <Button key={preset.id} size="sm" variant="outline" onClick={() => props.onAddText(preset.id)}>
            {preset.label}
          </Button>
        ))}
      </div>
      {!clip?.text ? (
        <p className="text-sm text-slate-500">{t('recorder.studio.textEmpty')}</p>
      ) : (
        <div className="space-y-3">
          <Textarea value={clip.text.content} onChange={(event) => props.onPatchText(clip.id, { content: event.target.value })} />
          <Field label={t('recorder.studio.font')}>
            <Select value={clip.text.fontFamily} onValueChange={(value) => props.onPatchText(clip.id, { fontFamily: value })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TEXT_FONTS.map((font) => (
                  <SelectItem key={font} value={font}>
                    {font.split(',')[0]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={`${t('recorder.studio.fontSize')} ${Math.round(clip.text.fontSize * 1000) / 10}`}>
            <Slider min={2} max={16} value={[clip.text.fontSize * 100]} onValueChange={(values) => props.onPatchText(clip.id, { fontSize: (values[0] ?? 5) / 100 })} />
          </Field>
          <Field label={t('recorder.studio.weight')}>
            <Slider min={300} max={800} step={100} value={[clip.text.fontWeight]} onValueChange={(values) => props.onPatchText(clip.id, { fontWeight: values[0] ?? 600 })} />
          </Field>
          <div className="flex gap-3">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={clip.text.italic} onCheckedChange={(checked) => props.onPatchText(clip.id, { italic: checked })} /> Italic
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={clip.text.underline} onCheckedChange={(checked) => props.onPatchText(clip.id, { underline: checked })} /> Underline
            </label>
          </div>
          <Field label={t('recorder.studio.color')}>
            <input type="color" value={clip.text.color} onChange={(event) => props.onPatchText(clip.id, { color: event.target.value })} />
          </Field>
          <label className="flex items-center justify-between text-sm">
            {t('recorder.studio.textBg')}
            <Switch checked={clip.text.backgroundEnabled} onCheckedChange={(checked) => props.onPatchText(clip.id, { backgroundEnabled: checked })} />
          </label>
          {clip.text.backgroundEnabled && (
            <input type="color" value={clip.text.backgroundColor} onChange={(event) => props.onPatchText(clip.id, { backgroundColor: event.target.value })} />
          )}
          <Field label={t('recorder.studio.align')}>
            <Select value={clip.text.align} onValueChange={(value) => props.onPatchText(clip.id, { align: value as 'left' | 'center' | 'right' })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="left">Left</SelectItem>
                <SelectItem value="center">Center</SelectItem>
                <SelectItem value="right">Right</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={t('recorder.studio.letterSpacing')}>
            <Slider min={0} max={20} value={[clip.text.letterSpacing]} onValueChange={(values) => props.onPatchText(clip.id, { letterSpacing: values[0] ?? 0 })} />
          </Field>
          <Field label={t('recorder.studio.lineHeight')}>
            <Slider min={80} max={200} value={[clip.text.lineHeight * 100]} onValueChange={(values) => props.onPatchText(clip.id, { lineHeight: (values[0] ?? 120) / 100 })} />
          </Field>
          <Field label={t('recorder.studio.opacity')}>
            <Slider min={0} max={100} value={[clip.text.opacity * 100]} onValueChange={(values) => props.onPatchText(clip.id, { opacity: (values[0] ?? 100) / 100 })} />
          </Field>
          <Field label={t('recorder.studio.outline')}>
            <Slider min={0} max={8} value={[clip.text.outlineWidth]} onValueChange={(values) => props.onPatchText(clip.id, { outlineWidth: values[0] ?? 0 })} />
          </Field>
          <Field label={t('recorder.studio.shadow')}>
            <Slider min={0} max={24} value={[clip.text.shadowBlur]} onValueChange={(values) => props.onPatchText(clip.id, { shadowBlur: values[0] ?? 0 })} />
          </Field>
          <Field label={t('recorder.studio.rotation')}>
            <Slider min={-180} max={180} value={[clip.text.rotation]} onValueChange={(values) => props.onPatchText(clip.id, { rotation: values[0] ?? 0 })} />
          </Field>
          <Field label={t('recorder.studio.animation')}>
            <Select value={clip.text.animation} onValueChange={(value) => props.onPatchText(clip.id, { animation: value as NonNullable<EditorClip['text']>['animation'] })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['none', 'fade-in', 'fade-out', 'fade', 'slide-in', 'slide-out', 'scale'].map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t('recorder.editor.start')}>
            <Input type="number" value={Math.round(clip.startMs)} onChange={(event) => props.onPatchClip(clip.id, { startMs: Number(event.target.value) })} />
          </Field>
          <Field label={t('recorder.editor.end')}>
            <Input type="number" value={Math.round(clip.endMs)} onChange={(event) => props.onPatchClip(clip.id, { endMs: Number(event.target.value) })} />
          </Field>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => props.onDuplicateClip(clip.id)}>
              {t('recorder.studio.duplicate')}
            </Button>
            <Button size="sm" variant="outline" className="text-destructive" onClick={() => props.onDeleteClip(clip.id)}>
              {t('common.delete')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function ZoomPanel(props: EditorToolPanelProps) {
  const { t } = useTranslation()
  const selected = props.project.zoomSegments.find((item) => item.id === props.selectedZoomId) ?? props.project.zoomSegments[0]
  return (
    <div className="space-y-4">
      <Button className="w-full" onClick={props.onAddZoom}>
        <PlusIcon className="size-4" />
        {t('recorder.studio.addZoom')}
      </Button>
      <div className="space-y-2">
        {props.project.zoomSegments.map((segment) => (
          <button
            key={segment.id}
            type="button"
            className={`w-full rounded-lg border p-2 text-left text-xs ${segment.id === selected?.id ? 'border-blue-500 bg-blue-50' : 'border-slate-200'}`}
            onClick={() => props.onSelectZoom(segment.id)}
          >
            {formatEditorClock(segment.startMs)}–{formatEditorClock(segment.endMs)} · {Math.round(segment.toScale * 100)}%
          </button>
        ))}
      </div>
      {selected && (
        <div className="space-y-3">
          <Field label={`${t('recorder.studio.scale')} ${Math.round(selected.toScale * 100)}%`}>
            <Slider min={50} max={300} value={[selected.toScale * 100]} onValueChange={(values) => props.onPatchZoom(selected.id, { toScale: (values[0] ?? 100) / 100 })} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button size="xs" variant="outline" onClick={() => props.onPatchZoom(selected.id, { toScale: Math.min(3, selected.toScale + 0.25) })}>
              {t('recorder.studio.zoomIn')}
            </Button>
            <Button size="xs" variant="outline" onClick={() => props.onPatchZoom(selected.id, { toScale: Math.max(0.5, selected.toScale - 0.25) })}>
              {t('recorder.studio.zoomOut')}
            </Button>
            <Button size="xs" variant="outline" onClick={() => props.onPatchZoom(selected.id, { toScale: 1, fromScale: 1, toX: 0.5, toY: 0.5 })}>
              {t('recorder.studio.fit')}
            </Button>
            <Button size="xs" variant="outline" onClick={() => props.onPatchZoom(selected.id, { toScale: 1.15, fromScale: 1, toX: 0.5, toY: 0.5 })}>
              {t('recorder.studio.fill')}
            </Button>
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((scale) => (
              <Button key={scale} size="xs" variant="outline" onClick={() => props.onPatchZoom(selected.id, { toScale: scale, fromScale: 1 })}>
                {Math.round(scale * 100)}%
              </Button>
            ))}
            <Button size="xs" variant="outline" onClick={() => props.onPatchZoom(selected.id, { toScale: 1, fromScale: 1, fromX: 0.5, fromY: 0.5, toX: 0.5, toY: 0.5 })}>
              {t('recorder.studio.reset')}
            </Button>
          </div>
          <Field label="X">
            <Slider min={0} max={100} value={[selected.toX * 100]} onValueChange={(values) => props.onPatchZoom(selected.id, { toX: (values[0] ?? 50) / 100 })} />
          </Field>
          <Field label="Y">
            <Slider min={0} max={100} value={[selected.toY * 100]} onValueChange={(values) => props.onPatchZoom(selected.id, { toY: (values[0] ?? 50) / 100 })} />
          </Field>
          <Field label={t('recorder.studio.transition')}>
            <Slider min={0} max={2000} value={[selected.transitionMs]} onValueChange={(values) => props.onPatchZoom(selected.id, { transitionMs: values[0] ?? 0 })} />
          </Field>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => props.onDuplicateZoom(selected.id)}>
              {t('recorder.studio.duplicate')}
            </Button>
            <Button size="sm" variant="outline" className="text-destructive" onClick={() => props.onDeleteZoom(selected.id)}>
              {t('common.delete')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function BlurPanel(props: EditorToolPanelProps) {
  const { t } = useTranslation()
  const selected = props.project.blurRegions.find((item) => item.id === props.selectedBlurId) ?? props.project.blurRegions[0]
  return (
    <div className="space-y-4">
      <Button className="w-full" onClick={props.onAddBlur}>
        {t('recorder.studio.addBlur')}
      </Button>
      <p className="text-xs text-slate-500">{t('recorder.studio.blurManual')}</p>
      {props.project.blurRegions.map((region) => (
        <button
          key={region.id}
          type="button"
          className={`w-full rounded-lg border p-2 text-left text-xs ${region.id === selected?.id ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}
          onClick={() => props.onSelectBlur(region.id)}
        >
          {region.mode} · {formatEditorClock(region.startMs)}–{formatEditorClock(region.endMs)}
        </button>
      ))}
      {selected && (
        <div className="space-y-3">
          <Field label={t('recorder.studio.blurMode')}>
            <Select value={selected.mode} onValueChange={(value) => props.onPatchBlur(selected.id, { mode: value as BlurMode })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BLUR_MODES.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {mode}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t('recorder.studio.intensity')}>
            <Slider min={2} max={48} value={[selected.intensity]} onValueChange={(values) => props.onPatchBlur(selected.id, { intensity: values[0] ?? 18 })} />
          </Field>
          {selected.mode === 'solid' && (
            <input type="color" value={selected.color} onChange={(event) => props.onPatchBlur(selected.id, { color: event.target.value })} />
          )}
          <Field label={t('recorder.editor.start')}>
            <Input type="number" value={Math.round(selected.startMs)} onChange={(event) => props.onPatchBlur(selected.id, { startMs: Number(event.target.value) })} />
          </Field>
          <Field label={t('recorder.editor.end')}>
            <Input type="number" value={Math.round(selected.endMs)} onChange={(event) => props.onPatchBlur(selected.id, { endMs: Number(event.target.value) })} />
          </Field>
          <Button size="sm" variant="outline" onClick={() => props.onKeyframeBlur(selected.id)}>
            {t('recorder.studio.addKeyframe')}
          </Button>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => props.onDuplicateBlur(selected.id)}>
              {t('recorder.studio.duplicate')}
            </Button>
            <Button size="sm" variant="outline" className="text-destructive" onClick={() => props.onDeleteBlur(selected.id)}>
              {t('common.delete')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function CropPanel(props: EditorToolPanelProps) {
  const { t } = useTranslation()
  const aspects: CropAspect[] = ['original', '16:9', '9:16', '1:1', '4:3', '3:2', '4:5', 'custom']
  const rect = props.project.crop.rect
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-2">
        {aspects.map((aspect) => (
          <Button key={aspect} size="xs" variant={props.project.crop.aspect === aspect ? 'default' : 'outline'} onClick={() => props.onCropAspect(aspect)}>
            {aspect}
          </Button>
        ))}
      </div>
      {(['x', 'y', 'width', 'height'] as const).map((key) => (
        <Field key={key} label={key}>
          <Slider min={0} max={100} value={[rect[key] * 100]} onValueChange={(values) => props.onCropRect(key, (values[0] ?? 0) / 100)} />
        </Field>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button size="xs" variant="outline" onClick={() => props.onRotate(90)}>
          90°
        </Button>
        <Button size="xs" variant="outline" onClick={() => props.onRotate(180)}>
          180°
        </Button>
        <Button size="xs" variant="outline" onClick={() => props.onRotate(270)}>
          270°
        </Button>
        <Button size="xs" variant="outline" onClick={() => props.onFlip('h')}>
          {t('recorder.studio.flipH')}
        </Button>
        <Button size="xs" variant="outline" onClick={() => props.onFlip('v')}>
          {t('recorder.studio.flipV')}
        </Button>
        <Button size="xs" variant="outline" onClick={props.onCenterCrop}>
          {t('recorder.studio.center')}
        </Button>
        <Button size="xs" variant="outline" onClick={props.onResetCrop}>
          {t('recorder.studio.reset')}
        </Button>
      </div>
    </div>
  )
}

function AudioPanel(props: EditorToolPanelProps) {
  const { t } = useTranslation()
  const clips = props.project.clips.filter((clip) => clip.kind === 'audio' || (clip.kind === 'video' && clip.audioLinked))
  const selected = clips.find((clip) => clip.id === props.selectedClipId) ?? clips[0]
  return (
    <div className="space-y-4">
      {clips.map((clip) => (
        <button
          key={clip.id}
          type="button"
          className={`w-full rounded-lg border p-2 text-left text-xs ${clip.id === selected?.id ? 'border-blue-500 bg-blue-50' : 'border-slate-200'}`}
          onClick={() => props.onSelectClip(clip.id)}
        >
          {clip.name} · {Math.round(clip.volume * 100)}%
        </button>
      ))}
      {selected && (
        <div className="space-y-3">
          <label className="flex items-center justify-between text-sm">
            {t('recorder.editor.mute')}
            <Switch checked={selected.muted} onCheckedChange={(checked) => props.onPatchClip(selected.id, { muted: checked })} />
          </label>
          <Field label={`${t('recorder.editor.volume')} ${Math.round(selected.volume * 100)}%`}>
            <Slider min={0} max={150} value={[selected.volume * 100]} onValueChange={(values) => props.onPatchClip(selected.id, { volume: (values[0] ?? 100) / 100 })} />
          </Field>
          <Field label={t('recorder.studio.fadeIn')}>
            <Slider min={0} max={5000} value={[selected.fadeInMs]} onValueChange={(values) => props.onPatchClip(selected.id, { fadeInMs: values[0] ?? 0 })} />
          </Field>
          <Field label={t('recorder.studio.fadeOut')}>
            <Slider min={0} max={5000} value={[selected.fadeOutMs]} onValueChange={(values) => props.onPatchClip(selected.id, { fadeOutMs: values[0] ?? 0 })} />
          </Field>
          <label className="flex items-center justify-between text-sm">
            {t('recorder.studio.exportSilent')}
            <Switch checked={props.project.exportWithoutAudio} onCheckedChange={(checked) => props.onPatchProject({ exportWithoutAudio: checked })} />
          </label>
        </div>
      )}
    </div>
  )
}

function DetailsPanel(props: EditorToolPanelProps) {
  const clip = props.project.clips.find((item) => item.id === props.selectedClipId)
  const asset = clip?.assetId ? props.project.assets.find((item) => item.id === clip.assetId) : undefined
  const rows = useMemo(() => {
    if (clip) {
      const media = asset
        ? detailsFromAsset(asset, {
            transparent: inspectImageTransparency(asset.mimeType),
            frameRate: asset.kind === 'video' ? props.project.fps : undefined,
          })
        : null
      return { media, clip: clipDetails(clip, asset), project: null }
    }
    return { media: null, clip: null, project: projectDetails(props.project) }
  }, [asset, clip, props.project])

  const renderValue = (value: unknown) => {
    if (value === undefined || value === null || value === '') return UNKNOWN_META
    if (typeof value === 'boolean') return value ? 'Yes' : 'No'
    return String(value)
  }

  return (
    <div className="space-y-4 text-sm">
      <Field label="Project title">
        <Input value={props.project.title} onChange={(event) => props.onPatchProject({ title: event.target.value })} />
      </Field>
      <Field label="Description">
        <Textarea value={props.project.description} onChange={(event) => props.onPatchProject({ description: event.target.value })} />
      </Field>
      {clip && (
        <Field label="Clip name">
          <Input value={clip.name} onChange={(event) => props.onPatchClip(clip.id, { name: event.target.value })} />
        </Field>
      )}
      <dl className="space-y-1.5 text-xs">
        {rows.media &&
          Object.entries(rows.media).map(([key, value]) => (
            <div key={key} className="flex justify-between gap-3">
              <dt className="text-slate-500">{key}</dt>
              <dd className="font-mono">{renderValue(value)}</dd>
            </div>
          ))}
        {rows.clip &&
          Object.entries(rows.clip).map(([key, value]) => (
            <div key={`clip-${key}`} className="flex justify-between gap-3">
              <dt className="text-slate-500">{key}</dt>
              <dd className="font-mono">{renderValue(value)}</dd>
            </div>
          ))}
        {rows.project &&
          Object.entries(rows.project).map(([key, value]) => (
            <div key={`project-${key}`} className="flex justify-between gap-3">
              <dt className="text-slate-500">{key}</dt>
              <dd className="font-mono">{renderValue(value)}</dd>
            </div>
          ))}
      </dl>
    </div>
  )
}
