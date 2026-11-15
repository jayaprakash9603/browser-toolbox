import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MicIcon } from 'lucide-react'

import { isExtensionMessage } from '@/core/messaging/types'
import {
  RECORDER_COUNTDOWN_MS,
  RECORDER_COUNTDOWN_SECONDS,
  RECORDER_COUNTDOWN_SETTLE_MS,
} from '@/core/recorder/countdown'
import { defaultRecordingName } from '@/core/recorder/format'
import { loadRecorderSettings, videoConstraints } from '@/core/recorder/settings'
import type { RecorderFps, RecorderQuality, RecordingSource } from '@/core/recorder/types'
import { Button } from '@/shared/components/ui/button'

import { showRecorderCountdown, unmountRecorderCountdown } from '@/chrome/background/recorder/controls'

import { chooseDesktopSource } from './desktopPicker'
import { startRecording, type ActiveRecording } from './engine'

function reportMic(granted: boolean): void {
  void chrome.runtime.sendMessage({ type: 'RECORDER_MIC_RESULT', granted }).catch(() => undefined)
}

async function askMicrophone(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((track) => track.stop())
    return true
  } catch {
    return false
  }
}

/** Runs inside an invisible frame on the current page; Chrome shows its standard prompt. */
function EmbeddedMicPermission() {
  useEffect(() => {
    void askMicrophone().then(reportMic)
  }, [])
  return null
}

/** Fallback window for pages where a frame cannot be injected (chrome:// pages, the Web Store). */
function MicPermission() {
  const { t } = useTranslation()
  const [state, setState] = useState<'idle' | 'granted' | 'denied'>('idle')

  const request = async () => {
    const granted = await askMicrophone()
    reportMic(granted)
    setState(granted ? 'granted' : 'denied')
    if (granted) window.setTimeout(() => window.close(), 1200)
  }

  return (
    <div className="flex flex-col items-center gap-4 p-6 text-center">
      <MicIcon className="size-10 text-primary" />
      <h1 className="text-lg font-semibold">{t('recorder.window.micTitle')}</h1>
      <p className="text-sm text-muted-foreground">{t('recorder.window.micHint')}</p>
      {state === 'granted' ? (
        <p className="text-sm font-medium text-emerald-600">{t('recorder.window.micGranted')}</p>
      ) : (
        <Button onClick={() => void request()}>{t('recorder.window.micAllow')}</Button>
      )}
      {state === 'denied' && <p className="text-sm text-destructive">{t('recorder.window.micDenied')}</p>}
    </div>
  )
}

const HEARTBEAT_MS = 1000

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

type Stage = 'picking' | 'recording' | 'saving' | 'error'

function send(message: Record<string, unknown>): void {
  void chrome.runtime.sendMessage(message).catch(() => undefined)
}

async function captureDesktop(streamId: string, withAudio: boolean, quality: RecorderQuality, fps: RecorderFps) {
  const { width, height } = videoConstraints(quality)
  const mandatory = { chromeMediaSource: 'desktop', chromeMediaSourceId: streamId }
  const video: Record<string, number | string> = { ...mandatory, maxFrameRate: fps }
  if (width) video.maxWidth = width
  if (height) video.maxHeight = height
  return navigator.mediaDevices.getUserMedia({
    audio: withAudio ? ({ mandatory } as MediaTrackConstraints) : false,
    video: { mandatory: video } as MediaTrackConstraints,
  })
}

/** Pinned recorder tab: opens Chrome's share picker on load and owns the recording. */
function PageRecorder({ id, source, returnTabId }: { id: string; source: RecordingSource; returnTabId?: number }) {
  const { t } = useTranslation()
  const [stage, setStage] = useState<Stage>('picking')
  const [error, setError] = useState('')
  const recordingRef = useRef<ActiveRecording | null>(null)
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const launchedRef = useRef(false)

  const finish = useCallback(async (save = true) => {
    const recording = recordingRef.current
    if (!recording) return
    recordingRef.current = null
    if (heartbeatRef.current) clearInterval(heartbeatRef.current)
    setStage('saving')
    try {
      await recording.stop({ save })
      send({ type: 'RECORDER_FINISHED', id, saved: save })
    } catch (e) {
      send({ type: 'RECORDER_FINISHED', id, error: e instanceof Error ? e.message : String(e), saved: false })
    }
  }, [id])

  useEffect(() => {
    const onMessage = (raw: unknown) => {
      if (!isExtensionMessage(raw) || raw.type !== 'RECORDER_CONTROL' || raw.id !== id) return
      const recording = recordingRef.current
      if (!recording) return
      if (raw.action === 'pause') recording.pause()
      else if (raw.action === 'resume') recording.resume()
      else if (raw.action === 'mute') recording.setMicMuted(true)
      else if (raw.action === 'unmute') recording.setMicMuted(false)
      else if (raw.action === 'discard') void finish(false)
      else void finish(true)
    }
    const onUnload = (event: BeforeUnloadEvent) => {
      if (recordingRef.current) event.preventDefault()
    }
    chrome.runtime.onMessage.addListener(onMessage)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [id, finish])

  useEffect(() => {
    if (launchedRef.current) return
    launchedRef.current = true
    const run = async () => {
      const settings = await loadRecorderSettings()
      const pick = await chooseDesktopSource(source)
      if (!pick) {
        send({ type: 'RECORDER_STOP' })
        return
      }
      let video: MediaStream
      try {
        video = await captureDesktop(pick.streamId, pick.audio && settings.tabAudio, settings.quality, settings.fps)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
        setStage('error')
        send({ type: 'RECORDER_STOP' })
        return
      }
      const mic = settings.mic
        ? await navigator.mediaDevices
            .getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                ...(settings.micDeviceId ? { deviceId: { exact: settings.micDeviceId } } : {}),
              },
            })
            .catch(() =>
              navigator.mediaDevices
                .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
                .catch(() => null),
            )
        : null
      if (returnTabId != null) {
        await chrome.tabs.update(returnTabId, { active: true }).catch(() => undefined)
      }
      if (settings.countdown) {
        if (returnTabId == null) {
          showRecorderCountdown(RECORDER_COUNTDOWN_SECONDS)
          await sleep(RECORDER_COUNTDOWN_MS)
          unmountRecorderCountdown()
          await sleep(RECORDER_COUNTDOWN_SETTLE_MS)
        } else {
          const response = (await chrome.runtime
            .sendMessage({ type: 'RECORDER_COUNTDOWN_BEGIN', id, tabId: returnTabId })
            .catch(() => undefined)) as { ok?: boolean; error?: string } | undefined
          if (!response?.ok) {
            setError(response?.error ?? 'Could not show the countdown on this page.')
            setStage('error')
            send({ type: 'RECORDER_STOP' })
            return
          }
          const waited = (await chrome.runtime
            .sendMessage({ type: 'RECORDER_COUNTDOWN_WAIT', id })
            .catch(() => undefined)) as { ok?: boolean } | undefined
          if (!waited?.ok) {
            unmountRecorderCountdown()
            await sleep(RECORDER_COUNTDOWN_SETTLE_MS)
          }
        }
      }
      recordingRef.current = await startRecording({
        id,
        source,
        video,
        extraAudio: mic ? [mic] : [],
        fps: settings.fps,
        format: settings.format,
        name: defaultRecordingName(Date.now(), settings.filenameTemplate),
        folderId: settings.defaultFolderId,
        audio: { mic: Boolean(mic), tabAudio: pick.audio && settings.tabAudio },
        onEnded: () => void finish(true),
      })
      setStage('recording')
      send({ type: 'RECORDER_STARTED', id })
      heartbeatRef.current = setInterval(() => send({ type: 'RECORDER_HEARTBEAT', id }), HEARTBEAT_MS)
    }
    void run()
  }, [id, source, returnTabId, finish])

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-[#555]">
      <p className="sr-only">
        {stage === 'picking' && t('recorder.page.picking')}
        {stage === 'recording' && t('recorder.page.backgroundHint')}
        {stage === 'saving' && t('recorder.saving')}
        {stage === 'error' && error}
      </p>
      {stage === 'error' && (
        <p className="px-4 py-3 text-center text-xs text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function WebcamBubble() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stream: MediaStream | null = null
    void navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: 320, height: 320 }, audio: false })
      .then((next) => {
        stream = next
        if (videoRef.current) {
          videoRef.current.srcObject = next
          void videoRef.current.play()
        }
      })
      .catch(() => setError('Camera blocked'))
    return () => stream?.getTracks().forEach((track) => track.stop())
  }, [])

  return (
    <div className="flex h-full w-full items-center justify-center bg-slate-900 text-white">
      {error ? (
        <span className="px-2 text-center text-[11px]">{error}</span>
      ) : (
        <video ref={videoRef} muted playsInline className="h-full w-full object-cover" />
      )}
    </div>
  )
}

export function RecorderWindow() {
  const params = new URLSearchParams(window.location.search)
  if (params.get('embed') === '1') return <EmbeddedMicPermission />
  if (params.get('mode') === 'webcam') return <WebcamBubble />
  if (params.get('mode') === 'record') {
    const returnTab = Number(params.get('returnTab'))
    return (
      <PageRecorder
        id={params.get('id') ?? ''}
        source={(params.get('source') as RecordingSource | null) ?? 'screen'}
        returnTabId={Number.isInteger(returnTab) && returnTab > 0 ? returnTab : undefined}
      />
    )
  }
  return <MicPermission />
}
