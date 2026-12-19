import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppWindowIcon, CropIcon, MonitorIcon, PanelTopIcon } from 'lucide-react'

import type { ExtensionResponse } from '@/core/messaging/types'
import { DEFAULT_RECORDER_SETTINGS, loadRecorderSettings, saveRecorderSettings } from '@/core/recorder/settings'
import type { RecorderFps, RecorderQuality, RecorderSettings, RecordingSource } from '@/core/recorder/types'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Segmented } from '@/shared/components/ui/segmented'
import { Switch } from '@/shared/components/ui/switch'

import { microphonePermission } from './useRecorder'

const SOURCES: { value: RecordingSource; icon: typeof MonitorIcon; labelKey: string }[] = [
  { value: 'tab', icon: PanelTopIcon, labelKey: 'recorder.source.tab' },
  { value: 'window', icon: AppWindowIcon, labelKey: 'recorder.source.window' },
  { value: 'screen', icon: MonitorIcon, labelKey: 'recorder.source.screen' },
  { value: 'region', icon: CropIcon, labelKey: 'recorder.source.region' },
]

const QUALITY_OPTIONS: { value: RecorderQuality; label: string }[] = [
  { value: '480p', label: '480p' },
  { value: '720p', label: '720p' },
  { value: '1080p', label: '1080p' },
  { value: '1440p', label: '1440p' },
  { value: 'source', label: 'Src' },
]

const FPS_OPTIONS: { value: `${RecorderFps}`; label: string }[] = [
  { value: '15', label: '15' },
  { value: '24', label: '24' },
  { value: '30', label: '30' },
  { value: '60', label: '60' },
]

type RecordingChoices = Pick<RecorderSettings, 'defaultSource' | 'mic' | 'tabAudio' | 'countdown' | 'quality' | 'fps'>

function choicesFrom(settings: RecorderSettings): RecordingChoices {
  return {
    defaultSource: settings.defaultSource,
    mic: settings.mic,
    tabAudio: settings.tabAudio,
    countdown: settings.countdown,
    quality: settings.quality,
    fps: settings.fps,
  }
}

async function requestRecording(source: RecordingSource, settings: RecorderSettings): Promise<ExtensionResponse<unknown> | undefined> {
  return (await chrome.runtime.sendMessage({ type: 'RECORDER_START', source, settings })) as
    | ExtensionResponse<unknown>
    | undefined
}

async function ensureMicrophone(): Promise<string | null> {
  if ((await microphonePermission()) === 'granted') return null
  const response = (await chrome.runtime.sendMessage({ type: 'RECORDER_REQUEST_MIC' })) as
    | { ok?: boolean; data?: { granted?: boolean; fallback?: boolean } }
    | undefined
  if (response?.ok && response.data?.granted) return null
  return response?.ok && response.data?.fallback ? 'micNeeded' : 'micBlocked'
}

interface NewRecordingDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onStarted?: () => void
}

export function NewRecordingDialog({ open, onOpenChange, onStarted }: NewRecordingDialogProps) {
  const { t } = useTranslation()
  const [settings, setSettings] = useState<RecorderSettings>(DEFAULT_RECORDER_SETTINGS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setError('')
    void loadRecorderSettings().then(setSettings)
  }, [open])

  const update = (patch: Partial<RecordingChoices>) => {
    setSettings((current) => ({ ...current, ...patch }))
  }

  const start = async () => {
    setBusy(true)
    setError('')
    try {
      const choices = choicesFrom(settings)
      await saveRecorderSettings(choices)
      if (settings.mic) {
        const micProblem = await ensureMicrophone()
        if (micProblem) {
          setError(t(`recorder.${micProblem}`))
          return
        }
      }
      const response = await requestRecording(settings.defaultSource, { ...settings, ...choices })
      if (response && response.ok === false) {
        setError(response.error ?? t('recorder.start'))
        return
      }
      onOpenChange(false)
      onStarted?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('recorder.library.newVideoTitle')}</DialogTitle>
          <DialogDescription>{t('recorder.library.newVideoHint')}</DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SOURCES.map(({ value, icon: Icon, labelKey }) => {
              const label = t(labelKey)
              return (
                <Button
                  key={value}
                  type="button"
                  variant={settings.defaultSource === value ? 'default' : 'outline'}
                  className="h-auto min-h-[4.25rem] w-full min-w-0 flex-col gap-1.5 whitespace-normal px-2 py-3"
                  aria-pressed={settings.defaultSource === value}
                  title={label}
                  onClick={() => update({ defaultSource: value })}
                >
                  <Icon className="size-5 shrink-0" />
                  <span className="w-full text-center text-xs leading-snug text-balance">{label}</span>
                </Button>
              )
            })}
          </div>
          {settings.defaultSource === 'region' && (
            <p className="text-[11px] leading-4 text-muted-foreground">{t('recorder.source.regionHint')}</p>
          )}

          <div className="flex min-w-0 flex-col gap-3 rounded-lg border p-3">
            <label htmlFor="new-recording-mic" className="flex items-center justify-between gap-3 text-sm">
              <span>{t('recorder.options.mic')}</span>
              <Switch id="new-recording-mic" checked={settings.mic} onCheckedChange={(mic) => update({ mic })} />
            </label>
            <label htmlFor="new-recording-audio" className="flex items-center justify-between gap-3 text-sm">
              <span>
                {t(settings.defaultSource === 'tab' || settings.defaultSource === 'region' ? 'recorder.options.tabAudio' : 'recorder.options.systemAudio')}
              </span>
              <Switch
                id="new-recording-audio"
                checked={settings.tabAudio}
                onCheckedChange={(tabAudio) => update({ tabAudio })}
              />
            </label>
            <label htmlFor="new-recording-countdown" className="flex items-center justify-between gap-3 text-sm">
              <span>{t('recorder.options.countdown')}</span>
              <Switch
                id="new-recording-countdown"
                checked={settings.countdown}
                onCheckedChange={(countdown) => update({ countdown })}
              />
            </label>
            <div className="flex min-w-0 flex-col gap-1.5 text-sm">
              <span>{t('recorder.options.quality')}</span>
              <Segmented<RecorderQuality>
                size="sm"
                fullWidth
                className="w-full min-w-0"
                ariaLabel={t('recorder.options.quality')}
                value={settings.quality}
                onValueChange={(quality) => update({ quality })}
                options={QUALITY_OPTIONS}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 text-sm">
              <span>{t('recorder.options.fps')}</span>
              <Segmented<`${RecorderFps}`>
                size="sm"
                fullWidth
                className="w-full min-w-0"
                ariaLabel={t('recorder.options.fps')}
                value={String(settings.fps) as `${RecorderFps}`}
                onValueChange={(fps) => update({ fps: Number(fps) as RecorderFps })}
                options={FPS_OPTIONS}
              />
            </div>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t('recorder.cancel')}
          </Button>
          <Button onClick={() => void start()} disabled={busy}>
            {t('recorder.start')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
