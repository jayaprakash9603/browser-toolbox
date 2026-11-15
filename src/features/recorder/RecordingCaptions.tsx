import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cuesToSrt, cuesToVtt, newCaptionCue, parseCaptionFile } from '@/core/recorder/captions'
import { formatClock } from '@/core/recorder/format'
import { saveCaptions } from '@/core/recorder/store'
import type { CaptionCue, RecordingMeta } from '@/core/recorder/types'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Input } from '@/shared/components/ui/input'
import { Textarea } from '@/shared/components/ui/textarea'

interface RecordingCaptionsProps {
  recording: RecordingMeta | null
  onClose: () => void
  onSaved: () => void
}

function downloadText(name: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function RecordingCaptions({ recording, onClose, onSaved }: RecordingCaptionsProps) {
  const { t } = useTranslation()
  const fileRef = useRef<HTMLInputElement>(null)
  const [cues, setCues] = useState<CaptionCue[]>(recording?.captions ?? [])

  useEffect(() => {
    setCues(recording?.captions ?? [])
  }, [recording?.id])

  const persist = async (next: CaptionCue[]) => {
    if (!recording) return
    setCues(next)
    await saveCaptions(recording.id, next)
    onSaved()
  }

  const updateCue = (id: string, patch: Partial<CaptionCue>) => {
    void persist(cues.map((cue) => (cue.id === id ? { ...cue, ...patch } : cue)))
  }

  return (
    <Dialog open={Boolean(recording)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('recorder.captions.title')}</DialogTitle>
          <DialogDescription>{t('recorder.captions.manualOnly')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void persist([...cues, newCaptionCue(cues.at(-1)?.endMs ?? 0)])}
          >
            {t('recorder.captions.add')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            {t('recorder.captions.import')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!cues.length}
            onClick={() => downloadText(`${recording?.name ?? 'captions'}.vtt`, cuesToVtt(cues), 'text/vtt')}
          >
            {t('recorder.captions.export')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!cues.length}
            onClick={() => downloadText(`${recording?.name ?? 'captions'}.srt`, cuesToSrt(cues), 'application/x-subrip')}
          >
            {t('recorder.captions.exportSrt')}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".vtt,.srt,text/vtt"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              const parsed = parseCaptionFile(await file.text())
              await persist(parsed)
            }}
          />
        </div>
        {cues.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('recorder.captions.empty')}</p>
        ) : (
          <ul className="max-h-[50vh] space-y-3 overflow-y-auto">
            {cues.map((cue) => (
              <li key={cue.id} className="grid gap-2 rounded-lg border p-3">
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs">
                    {t('recorder.captions.start')}
                    <Input
                      className="mt-1"
                      defaultValue={formatClock(cue.startMs)}
                      onBlur={(event) => {
                        const parts = event.target.value.split(':').map(Number)
                        if (parts.length < 3 || parts.some(Number.isNaN)) return
                        updateCue(cue.id, { startMs: ((parts[0] * 60 + parts[1]) * 60 + parts[2]) * 1000 })
                      }}
                    />
                  </label>
                  <label className="text-xs">
                    {t('recorder.captions.end')}
                    <Input
                      className="mt-1"
                      defaultValue={formatClock(cue.endMs)}
                      onBlur={(event) => {
                        const parts = event.target.value.split(':').map(Number)
                        if (parts.length < 3 || parts.some(Number.isNaN)) return
                        updateCue(cue.id, { endMs: ((parts[0] * 60 + parts[1]) * 60 + parts[2]) * 1000 })
                      }}
                    />
                  </label>
                </div>
                <Textarea
                  value={cue.text}
                  aria-label={t('recorder.captions.text')}
                  onChange={(event) => updateCue(cue.id, { text: event.target.value })}
                />
                <Button
                  size="xs"
                  variant="ghost"
                  className="justify-self-start text-destructive"
                  onClick={() => void persist(cues.filter((item) => item.id !== cue.id))}
                >
                  {t('common.delete')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
