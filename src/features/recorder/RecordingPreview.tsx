import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DownloadIcon, Maximize2Icon } from 'lucide-react'

import { activeCaption } from '@/core/recorder/captions'
import { formatDuration } from '@/core/recorder/format'
import { extensionForMime } from '@/core/recorder/mime'
import { getRecordingBlob } from '@/core/recorder/store'
import type { RecordingMeta } from '@/core/recorder/types'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select'

import { downloadRecording, fixInfiniteDuration } from './recordingMedia'

interface RecordingPreviewProps {
  recording: RecordingMeta | null
  onClose: () => void
}

export function RecordingPreview({ recording, onClose }: RecordingPreviewProps) {
  const { t } = useTranslation()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [url, setUrl] = useState('')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [timeMs, setTimeMs] = useState(0)
  const [speed, setSpeed] = useState('1')

  useEffect(() => {
    if (!recording) return
    let objectUrl = ''
    let cancelled = false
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

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.playbackRate = Number(speed) || 1
  }, [speed, url])

  const cue = recording ? activeCaption(recording.captions ?? [], timeMs) : undefined

  return (
    <Dialog open={Boolean(recording)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{recording?.name ?? t('recorder.preview.title')}</DialogTitle>
          <DialogDescription>
            {recording ? `${formatDuration(recording.durationMs)} · ${recording.source}` : ''}
          </DialogDescription>
        </DialogHeader>
        {url && (
          <div className="relative overflow-hidden rounded-lg bg-black">
            <video
              ref={videoRef}
              src={url}
              controls
              className="max-h-[70vh] w-full"
              onLoadedMetadata={(event) => fixInfiniteDuration(event.currentTarget)}
              onTimeUpdate={(event) => setTimeMs(event.currentTarget.currentTime * 1000)}
            />
            {cue?.text && (
              <p className="pointer-events-none absolute inset-x-4 bottom-12 rounded bg-black/70 px-3 py-1.5 text-center text-sm text-white">
                {cue.text}
              </p>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={!recording || !blob}
            onClick={() => recording && blob && downloadRecording(recording, blob)}
          >
            <DownloadIcon className="size-4" />
            {t('recorder.viewer.download', { ext: extensionForMime(recording?.mimeType ?? 'video/webm').toUpperCase() })}
          </Button>
          <Button
            variant="outline"
            onClick={() => void videoRef.current?.requestFullscreen()}
            disabled={!url}
          >
            <Maximize2Icon className="size-4" />
            Fullscreen
          </Button>
          <Select value={speed} onValueChange={setSpeed}>
            <SelectTrigger className="w-24" aria-label={t('recorder.preview.speed')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {['0.5', '1', '1.25', '1.5', '2'].map((value) => (
                <SelectItem key={value} value={value}>
                  {value}×
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </DialogContent>
    </Dialog>
  )
}
