import './i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AppWindowIcon,
  CircleStopIcon,
  CropIcon,
  MonitorIcon,
  PanelTopIcon,
  PauseIcon,
  PlayIcon,
  VideoIcon,
} from 'lucide-react'

import { getActiveBrowserTab } from '@/chrome/contentScriptClient'
import { sendMessage } from '@/core/messaging/messageService'
import type { ExtensionMessage, ExtensionResponse } from '@/core/messaging/types'
import { requestSiteAccess } from '@/core/permissions/siteAccess'
import { formatBytes, formatDuration } from '@/core/recorder/format'
import { recorderFormatSupported } from '@/core/recorder/mime'
import { DEFAULT_RECORDER_SETTINGS, loadRecorderSettings, saveRecorderSettings } from '@/core/recorder/settings'
import type {
  RecorderFps,
  RecorderFormat,
  RecorderQuality,
  RecorderSession,
  RecorderSettings,
  RecordingSource,
} from '@/core/recorder/types'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import { microphonePermission, useRecorderSession, useRecordings } from '@/features/recorder/useRecorder'
import { useActiveTabAccess } from '@/features/site-access/useActiveTabAccess'
import { ToolPage } from '@/shared/components/ToolPage'
import { Button } from '@/shared/components/ui/button'
import { Segmented } from '@/shared/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select'
import { Switch } from '@/shared/components/ui/switch'
import { useFocusTarget } from '@/shared/hooks/useFocusTarget'

import { useCaptureTool } from '../_shared'

const SOURCES: { value: RecordingSource; icon: typeof MonitorIcon; labelKey: string }[] = [
  { value: 'tab', icon: PanelTopIcon, labelKey: 'recorder.source.tab' },
  { value: 'window', icon: AppWindowIcon, labelKey: 'recorder.source.window' },
  { value: 'screen', icon: MonitorIcon, labelKey: 'recorder.source.screen' },
  { value: 'region', icon: CropIcon, labelKey: 'recorder.source.region' },
]

const RECENT_LIMIT = 5

async function request<T>(message: ExtensionMessage): Promise<ExtensionResponse<T>> {
  const response = (await chrome.runtime.sendMessage(message)) as ExtensionResponse<T> | undefined
  return response ?? { ok: false, error: 'The extension did not respond. Reload it and try again.' }
}

function openUrl(path: string) {
  void chrome.tabs.create({ url: chrome.runtime.getURL(path) })
}

function ToggleRow({
  id,
  label,
  checked,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-3 text-sm">
      <span className="min-w-0 flex-1 leading-snug">{label}</span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  )
}

export default function ScreenRecorderTool() {
  const { t } = useTranslation()
  const tool = useCaptureTool('screenshots.recorder')
  useFocusTarget()
  const tabAccess = useActiveTabAccess()
  const { session, elapsed, countdown } = useRecorderSession()
  const { recordings } = useRecordings()
  const [source, setSource] = useState<RecordingSource>(DEFAULT_RECORDER_SETTINGS.defaultSource)
  const [settings, setSettings] = useState<RecorderSettings>(DEFAULT_RECORDER_SETTINGS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([])

  useEffect(() => {
    void loadRecorderSettings().then((next) => {
      setSettings(next)
      setSource(next.defaultSource)
    })
  }, [])

  useEffect(() => {
    if (!settings.mic || typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return
    void navigator.mediaDevices.enumerateDevices().then((list) => {
      setMicDevices(list.filter((device) => device.kind === 'audioinput'))
    })
  }, [settings.mic])

  const patch = (next: Partial<RecorderSettings>) => {
    setSettings((prev) => ({ ...prev, ...next }))
    void saveRecorderSettings(next)
  }

  const start = async () => {
    setError('')
    setBusy(true)
    try {
      if (settings.countdown) {
        const url = tabAccess?.url
        if (tabAccess?.granted) {
          /* already allowed to inject into this tab */
        } else if (url) {
          const granted = await requestSiteAccess(url)
          if (!granted) {
            setError(t('recorder.needPageAccess'))
            return
          }
        } else {
          const tab = await getActiveBrowserTab()
          if (!tab?.url || isRestrictedCaptureUrl(tab.url)) {
            setError(t(tab?.url ? 'recorder.restrictedPage' : 'recorder.noTargetTab'))
            return
          }
          const granted = await requestSiteAccess(tab.url)
          if (!granted) {
            setError(t('recorder.needPageAccess'))
            return
          }
        }
      }
      if (settings.mic && (await microphonePermission()) !== 'granted') {
        const mic = await request<{ granted: boolean; fallback?: boolean }>({ type: 'RECORDER_REQUEST_MIC' })
        if (!mic.ok || !mic.data.granted) {
          setError(t(mic.ok && mic.data.fallback ? 'recorder.micNeeded' : 'recorder.micBlocked'))
          return
        }
      }
      const response = await request<{ session: RecorderSession }>({ type: 'RECORDER_START', source, settings })
      if (!response.ok) setError(response.error)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const paused = session?.phase === 'paused'
  const stopping = session?.phase === 'stopping'

  return (
    <ToolPage tool={tool}>
      <div className="flex min-w-0 max-w-full flex-col gap-5">
        {session ? (
          <section className="flex flex-col items-center gap-3 rounded-lg border p-4">
            <p className="flex items-center gap-2 text-2xl font-semibold tabular-nums">
              <span
                className={`size-3 rounded-full ${paused || stopping ? 'bg-amber-500' : 'animate-pulse bg-red-500'}`}
              />
              {countdown > 0
                ? String(countdown)
                : session.phase === 'pending'
                  ? t('recorder.starting')
                  : formatDuration(elapsed)}
            </p>
            <p className="text-xs text-muted-foreground">
              {stopping ? t('recorder.saving') : t(`recorder.source.${session.source}`)}
            </p>
            <div className={`flex gap-2 ${stopping ? 'hidden' : ''}`}>
              {session.phase !== 'pending' && (
                <Button
                  variant="outline"
                  onClick={() => void sendMessage({ type: paused ? 'RECORDER_RESUME' : 'RECORDER_PAUSE' })}
                >
                  {paused ? <PlayIcon className="size-4" /> : <PauseIcon className="size-4" />}
                  {t(paused ? 'recorder.resume' : 'recorder.pause')}
                </Button>
              )}
              <Button variant="destructive" onClick={() => void sendMessage({ type: 'RECORDER_STOP' })}>
                <CircleStopIcon className="size-4" />
                {t(session.phase === 'pending' ? 'recorder.cancel' : 'recorder.stop')}
              </Button>
            </div>
          </section>
        ) : (
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium">{t('recorder.settings.enabled')}</p>
                <p className="text-xs text-muted-foreground">
                  {settings.enabled ? t('recorder.tool.statusOn') : t('recorder.tool.statusOff')}
                </p>
              </div>
              <Switch
                checked={settings.enabled}
                onCheckedChange={(enabled) => patch({ enabled })}
                aria-label={t('recorder.settings.enabled')}
              />
            </div>
            <fieldset
              disabled={!settings.enabled}
              className="flex flex-col gap-4 border-0 p-0 m-0 disabled:pointer-events-none disabled:opacity-50"
            >
            <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-1.5 sm:grid-cols-4 sm:gap-2">
              {SOURCES.map(({ value, icon: Icon, labelKey }) => {
                const title = t(labelKey)
                return (
                  <Button
                    key={value}
                    variant={source === value ? 'default' : 'outline'}
                    className="h-auto min-h-[4.25rem] w-full min-w-0 flex-col gap-1.5 whitespace-normal px-2 py-3"
                    aria-pressed={source === value}
                    title={title}
                    onClick={() => {
                      setSource(value)
                      patch({ defaultSource: value })
                    }}
                  >
                    <Icon className="size-5 shrink-0" />
                    <span className="w-full whitespace-normal text-center text-xs leading-snug text-balance">{title}</span>
                  </Button>
                )
              })}
            </div>
            <div className="flex min-w-0 max-w-full flex-col gap-3 overflow-x-clip rounded-lg border p-3">
              <ToggleRow
                id="recorder-toolbar"
                label={t('recorder.options.floatingToolbar')}
                checked={settings.floatingToolbar}
                onChange={(floatingToolbar) => patch({ floatingToolbar })}
              />
              <p className="text-[11px] leading-4 break-words text-muted-foreground">{t('recorder.options.floatingToolbarHint')}</p>
              <ToggleRow
                id="recorder-mic"
                label={t('recorder.options.mic')}
                checked={settings.mic}
                onChange={(mic) => patch({ mic })}
              />
              {settings.mic && micDevices.length > 0 && (
                <label className="flex min-w-0 flex-col gap-1 text-sm">
                  <span>{t('recorder.options.micDevice')}</span>
                  <Select
                    value={settings.micDeviceId || 'default'}
                    onValueChange={(value) => patch({ micDeviceId: value === 'default' ? '' : value })}
                  >
                    <SelectTrigger className="w-full" aria-label={t('recorder.options.micDevice')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="default">{t('recorder.options.defaultMic')}</SelectItem>
                      {micDevices
                        .filter((device) => device.deviceId && device.deviceId !== 'default')
                        .map((device) => (
                          <SelectItem key={device.deviceId} value={device.deviceId} title={device.label}>
                            {device.label || t('recorder.options.defaultMic')}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </label>
              )}
              <ToggleRow
                id="recorder-audio"
                label={t(source === 'tab' || source === 'region' ? 'recorder.options.tabAudio' : 'recorder.options.systemAudio')}
                checked={settings.tabAudio}
                onChange={(tabAudio) => patch({ tabAudio })}
              />
              <p className="text-[11px] leading-4 break-words text-muted-foreground">{t('recorder.options.systemAudioHint')}</p>
              <ToggleRow
                id="recorder-countdown"
                label={t('recorder.options.countdown')}
                checked={settings.countdown}
                onChange={(countdown) => patch({ countdown })}
              />
              {settings.countdown && <p className="text-[11px] leading-4 break-words text-muted-foreground">{t('recorder.countdownOnPage')}</p>}
              {source === 'region' && (
                <p className="text-[11px] leading-4 break-words text-muted-foreground">{t('recorder.source.regionHint')}</p>
              )}
              <div className="flex min-w-0 flex-col gap-1.5 text-sm">
                <span>{t('recorder.options.quality')}</span>
                <Segmented<RecorderQuality>
                  size="sm"
                  fullWidth
                  className="w-full min-w-0"
                  ariaLabel={t('recorder.options.quality')}
                  value={settings.quality === '480p' || settings.quality === '1440p' || settings.quality === 'source' || settings.quality === '720p' || settings.quality === '1080p' ? settings.quality : '1080p'}
                  onValueChange={(quality) => patch({ quality })}
                  options={[
                    { value: '480p', label: '480p' },
                    { value: '720p', label: '720p' },
                    { value: '1080p', label: '1080p' },
                    { value: '1440p', label: '1440p' },
                    { value: 'source', label: 'Src' },
                  ]}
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
                  onValueChange={(fps) => patch({ fps: Number(fps) as RecorderFps })}
                  options={[
                    { value: '15', label: '15' },
                    { value: '24', label: '24' },
                    { value: '30', label: '30' },
                    { value: '60', label: '60' },
                  ]}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1.5 text-sm">
                <span>{t('recorder.options.format')}</span>
                <Segmented<RecorderFormat>
                  size="sm"
                  fullWidth
                  className="w-full min-w-0"
                  ariaLabel={t('recorder.options.format')}
                  value={settings.format}
                  onValueChange={(format) => patch({ format })}
                  options={[
                    { value: 'webm', label: t('recorder.options.formatWebm') },
                    {
                      value: 'mp4',
                      label: 'MP4',
                      disabled: !recorderFormatSupported('mp4'),
                      title: recorderFormatSupported('mp4')
                        ? t('recorder.options.formatMp4')
                        : t('recorder.options.formatMp4Unavailable'),
                    },
                  ]}
                />
              </div>
            </div>
            <Button className="h-10" disabled={busy} onClick={() => void start()}>
              <VideoIcon className="size-4" />
              {t('recorder.start')}
            </Button>
            <p className="text-xs text-muted-foreground">{t('recorder.hint')}</p>
            </fieldset>
          </section>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">{t('recorder.recent')}</h3>
            {recordings.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => openUrl('recording.html')}>
                {t('recorder.openLibrary')}
              </Button>
            )}
          </div>
          {recordings.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('recorder.empty')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {recordings.slice(0, RECENT_LIMIT).map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => openUrl(`recording.html?id=${encodeURIComponent(r.id)}`)}
                    className="flex w-full items-center gap-2 rounded-md border p-2 text-left text-xs hover:bg-muted"
                  >
                    {r.thumbnail ? (
                      <img src={r.thumbnail} alt="" className="h-9 w-14 shrink-0 rounded object-cover" />
                    ) : (
                      <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded bg-muted">
                        <VideoIcon className="size-4" />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.name}</span>
                      <span className="text-muted-foreground">
                        {formatDuration(r.durationMs)} · {formatBytes(r.size)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ToolPage>
  )
}
