import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatClock } from '@/core/recorder/format'
import { getRecordingBlob, notifyRecordingsChanged, replaceRecordingMedia, saveMeta } from '@/core/recorder/store'
import { transcodeRecording } from '@/core/recorder/trim'
import type { RecordingMeta } from '@/core/recorder/types'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Slider } from '@/shared/components/ui/slider'
import { Switch } from '@/shared/components/ui/switch'

import { fixInfiniteDuration } from './recordingMedia'

interface RecordingEditorProps {
  recording: RecordingMeta | null
  onClose: () => void
}

export function RecordingEditor({ recording, onClose }: RecordingEditorProps) {
  const { t } = useTranslation()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [url, setUrl] = useState('')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(0)
  const [mute, setMute] = useState(false)
  const [volume, setVolume] = useState(100)
  const [scale, setScale] = useState(100)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!recording) return
    let objectUrl = ''
    let cancelled = false
    setStart(0)
    setEnd(recording.durationMs)
    setError('')
    void getRecordingBlob(recording.id, recording.mimeType).then((next) => {
      if (cancelled) return
      objectUrl = URL.createObjectURL(next)
      setBlob(next)
      setUrl(objectUrl)
    })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      setUrl('')
      setBlob(null)
    }
  }, [recording?.id])

  const duration = recording?.durationMs ?? 0
  const range = useMemo(() => [start, Math.max(start + 120, end)], [start, end])

  const apply = async (asCopy: boolean) => {
    if (!recording || !blob) return
    setBusy(true)
    setError('')
    try {
      const nextBlob = await transcodeRecording(blob, {
        startMs: start,
        endMs: end,
        mute,
        volume: volume / 100,
        scale: scale / 100,
        onProgress: setProgress,
      })
      if (asCopy) {
        const copy: RecordingMeta = {
          ...recording,
          id: crypto.randomUUID(),
          name: `${recording.name} edit`,
          createdAt: Date.now(),
          durationMs: end - start,
          size: nextBlob.size,
          mimeType: nextBlob.type || recording.mimeType,
        }
        const { writeRecordingBlob } = await import('@/core/recorder/store')
        await writeRecordingBlob(copy.id, nextBlob)
        await saveMeta(copy)
        notifyRecordingsChanged()
      } else {
        await replaceRecordingMedia(recording.id, nextBlob, {
          durationMs: end - start,
          mimeType: nextBlob.type || recording.mimeType,
        })
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={Boolean(recording)} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('recorder.editor.title')}</DialogTitle>
          <DialogDescription>{t('recorder.editor.unsupported')}</DialogDescription>
        </DialogHeader>
        {url && (
          <video
            ref={videoRef}
            src={url}
            controls
            className="max-h-[40vh] w-full rounded-lg bg-black"
            onLoadedMetadata={(event) => fixInfiniteDuration(event.currentTarget)}
          />
        )}
        <div className="space-y-3">
          <p className="text-sm font-medium">{t('recorder.editor.trim')}</p>
          <Slider
            min={0}
            max={Math.max(duration, 1000)}
            step={100}
            value={range}
            thumbLabel={t('recorder.editor.trim')}
            onValueChange={(values) => {
              setStart(values[0] ?? 0)
              setEnd(values[1] ?? duration)
            }}
          />
          <p className="text-xs text-muted-foreground">
            {t('recorder.editor.start')}: {formatClock(start)} · {t('recorder.editor.end')}: {formatClock(end)}
          </p>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>{t('recorder.editor.mute')}</span>
            <Switch checked={mute} onCheckedChange={setMute} />
          </label>
          <label className="block text-sm">
            {t('recorder.editor.volume')} ({volume}%)
            <Slider min={0} max={200} value={[volume]} onValueChange={(values) => setVolume(values[0] ?? 100)} className="mt-2" />
          </label>
          <label className="block text-sm">
            {t('recorder.editor.scale')} ({scale}%)
            <Slider min={25} max={100} value={[scale]} onValueChange={(values) => setScale(values[0] ?? 100)} className="mt-2" />
          </label>
        </div>
        {busy && (
          <p className="text-sm text-muted-foreground">
            {t('recorder.editor.working')} {Math.round(progress * 100)}%
          </p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={!blob || busy} onClick={() => void apply(false)}>
            {t('recorder.editor.apply')}
          </Button>
          <Button variant="outline" disabled={!blob || busy} onClick={() => void apply(true)}>
            {t('recorder.editor.saveCopy')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
