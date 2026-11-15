import { defaultRecordingName } from '@/core/recorder/format'
import { videoConstraints } from '@/core/recorder/settings'
import type { CropRect, RecorderSettings } from '@/core/recorder/types'
import { isExtensionMessage, type ExtensionMessage } from '@/core/messaging/types'
import { startRecording, type ActiveRecording } from '@/features/recorder/engine'

const HEARTBEAT_MS = 1000

type StartMessage = Extract<ExtensionMessage, { type: 'OFFSCREEN_RECORDER_START' }>

type RegionCaptureTrack = MediaStreamTrack & {
  cropTo?: (target: unknown) => Promise<void>
  restrictTo?: (target: unknown) => Promise<void>
}

let active: {
  id: string
  recording: ActiveRecording
  heartbeat: ReturnType<typeof setInterval>
  track: RegionCaptureTrack | null
  usedNativeCrop: boolean
} | null = null

async function applyRegionIsolation(
  track: RegionCaptureTrack,
  restrictionTarget?: unknown,
  cropTarget?: unknown,
): Promise<boolean> {
  const hasRestrictTo = typeof track.restrictTo === 'function'
  const hasCropTo = typeof track.cropTo === 'function'
  let cropped = false
  if (restrictionTarget && hasRestrictTo) {
    try {
      await track.restrictTo!(restrictionTarget)
    } catch {}
  }
  if (cropTarget && hasCropTo) {
    try {
      await track.cropTo!(cropTarget)
      cropped = true
    } catch {}
  }
  // #region agent log
  fetch('http://127.0.0.1:7372/ingest/221d4602-0413-4652-acd5-4baac8a17e55',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'9a4680'},body:JSON.stringify({sessionId:'9a4680',runId:'post-fix',hypothesisId:'C',location:'offscreen/recorder.ts:applyRegionIsolation',message:'native isolation',data:{hasRestrictTo,hasCropTo,hasRestriction:!!restrictionTarget,hasCropTarget:!!cropTarget,cropped,settings:track.getSettings()},timestamp:Date.now()})}).catch(()=>undefined)
  // #endregion
  return cropped
}

function send(message: Record<string, unknown>): void {
  void chrome.runtime.sendMessage(message).catch(() => undefined)
}

async function captureTab(streamId: string, settings: RecorderSettings, crop?: CropRect): Promise<MediaStream> {
  const { width, height } = crop ? {} : videoConstraints(settings.quality)
  const mandatory = { chromeMediaSource: 'tab', chromeMediaSourceId: streamId }
  const video: Record<string, number | string> = {
    ...mandatory,
    maxFrameRate: settings.fps,
  }
  if (width) video.maxWidth = width
  if (height) video.maxHeight = height
  return navigator.mediaDevices.getUserMedia({
    audio: settings.tabAudio ? ({ mandatory } as MediaTrackConstraints) : false,
    video: { mandatory: video } as MediaTrackConstraints,
  })
}

async function captureMic(deviceId?: string): Promise<MediaStream | null> {
  try {
    const audio: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true }
    if (deviceId) audio.deviceId = { exact: deviceId }
    return await navigator.mediaDevices.getUserMedia({ audio })
  } catch {
    if (deviceId) {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        })
      } catch {
        return null
      }
    }
    return null
  }
}

async function finish(id: string, error?: string, save = true): Promise<void> {
  if (!active || active.id !== id) return
  const { recording, heartbeat } = active
  clearInterval(heartbeat)
  active = null
  try {
    await recording.stop({ save })
    send({ type: 'RECORDER_FINISHED', id, error, saved: save })
  } catch (e) {
    send({ type: 'RECORDER_FINISHED', id, error: e instanceof Error ? e.message : String(e), saved: false })
  }
}

async function start(message: StartMessage): Promise<void> {
  if (active) throw new Error('A recording is already running.')
  const { id, streamId, settings, delayMs = 0, crop, restrictionTarget, cropTarget } = message
  const video = await captureTab(streamId, settings, crop)
  const track = (video.getVideoTracks()[0] as RegionCaptureTrack | undefined) ?? null
  const usedNativeCrop = track
    ? await applyRegionIsolation(track, restrictionTarget, cropTarget)
    : false
  const mic = settings.mic ? await captureMic(settings.micDeviceId) : null
  if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
  const recording = await startRecording({
    id,
    source: crop ? 'region' : 'tab',
    video,
    extraAudio: mic ? [mic] : [],
    monitorAudio: settings.tabAudio,
    crop: usedNativeCrop ? undefined : crop,
    fps: settings.fps,
    format: settings.format,
    name: defaultRecordingName(Date.now(), settings.filenameTemplate),
    folderId: settings.defaultFolderId,
    audio: { mic: Boolean(mic), tabAudio: settings.tabAudio },
    onEnded: () => void finish(id),
  })
  const heartbeat = setInterval(() => send({ type: 'RECORDER_HEARTBEAT', id }), HEARTBEAT_MS)
  active = { id, recording, heartbeat, track, usedNativeCrop }
  send({ type: 'RECORDER_STARTED', id })
}

chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
  if (!isExtensionMessage(raw)) return false
  if (raw.type === 'OFFSCREEN_RECORDER_START') {
    start(raw)
      .then(() => sendResponse({ ok: true, data: { started: true } }))
      .catch((error: unknown) =>
        sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
      )
    return true
  }
  if (raw.type === 'OFFSCREEN_RECORDER_CROP' && active?.id === raw.id) {
    if (!active.usedNativeCrop) active.recording.setCrop(raw.crop)
    sendResponse({ ok: true })
    return false
  }
  if (raw.type === 'OFFSCREEN_RECORDER_RESTRICT' && active?.id === raw.id) {
    const track = active.track
    if (active.usedNativeCrop && track && typeof track.restrictTo === 'function') {
      void track.restrictTo(raw.restrictionTarget).catch(() => undefined)
    }
    sendResponse({ ok: true })
    return false
  }
  if (raw.type === 'OFFSCREEN_RECORDER_CROP_TARGET' && active?.id === raw.id) {
    const track = active.track
    if (active.usedNativeCrop && track && typeof track.cropTo === 'function') {
      void track.cropTo(raw.cropTarget).catch(() => undefined)
    }
    sendResponse({ ok: true })
    return false
  }
  if (raw.type === 'RECORDER_CONTROL' && active?.id === raw.id) {
    if (raw.action === 'pause') active.recording.pause()
    else if (raw.action === 'resume') active.recording.resume()
    else if (raw.action === 'mute') active.recording.setMicMuted(true)
    else if (raw.action === 'unmute') active.recording.setMicMuted(false)
    else if (raw.action === 'discard') void finish(raw.id, undefined, false)
    else void finish(raw.id)
    return false
  }
  return false
})
