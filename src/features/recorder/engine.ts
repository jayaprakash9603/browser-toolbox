import { cropSourceRect, normalizeCrop } from '@/core/recorder/crop'
import { defaultRecordingName } from '@/core/recorder/format'
import { pickMimeType } from '@/core/recorder/mime'
import { appendChunk, dropChunks, notifyRecordingsChanged, saveMeta } from '@/core/recorder/store'
import type { CropRect, RecorderFormat, RecordingMeta, RecordingSource } from '@/core/recorder/types'

const TIMESLICE_MS = 1000

export interface ActiveRecording {
  pause(): void
  resume(): void
  setMicMuted(muted: boolean): void
  setCrop(crop: CropRect): void
  stop(options?: { save?: boolean }): Promise<RecordingMeta | null>
}

export interface StartRecordingOptions {
  id: string
  source: RecordingSource
  video: MediaStream
  /** Extra audio inputs (microphone) mixed into the recording. */
  extraAudio?: MediaStream[]
  /** Route the captured audio back to the speakers (tab capture mutes the tab otherwise). */
  monitorAudio?: boolean
  crop?: CropRect
  fps?: number
  format?: RecorderFormat
  name?: string
  folderId?: string | null
  audio?: { mic: boolean; tabAudio: boolean }
  onEnded?: () => void
}

function mixAudio(
  sources: MediaStream[],
  monitor: MediaStream | null,
): { track: MediaStreamTrack | null; close: () => void } {
  const withAudio = sources.filter((s) => s.getAudioTracks().length > 0)
  if (!withAudio.length) return { track: null, close: () => undefined }
  const ctx = new AudioContext()
  const dest = ctx.createMediaStreamDestination()
  for (const stream of withAudio) {
    const node = ctx.createMediaStreamSource(stream)
    node.connect(dest)
    if (stream === monitor) node.connect(ctx.destination)
  }
  return { track: dest.stream.getAudioTracks()[0] ?? null, close: () => void ctx.close() }
}

type Snapshot = { thumbnail?: string; width?: number; height?: number }

type ImageCaptureCtor = new (track: MediaStreamTrack) => { grabFrame(): Promise<ImageBitmap> }

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** Grabs a frame from the live track, so Stop never has to decode the finished file. */
async function snapshotTrack(track: MediaStreamTrack | undefined): Promise<Snapshot> {
  if (!track) return {}
  const { width, height } = track.getSettings()
  const Capture = (globalThis as { ImageCapture?: ImageCaptureCtor }).ImageCapture
  if (!Capture || typeof OffscreenCanvas === 'undefined' || track.readyState !== 'live') return { width, height }
  try {
    const bitmap = await new Capture(track).grabFrame()
    const scale = Math.min(1, 320 / Math.max(1, bitmap.width))
    const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale))
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const size = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 })
    return { thumbnail: await blobToDataUrl(blob), ...size }
  } catch {
    return { width, height }
  }
}

const THUMBNAIL_DELAY_MS = 1000
const STOP_SNAPSHOT_TIMEOUT_MS = 500

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([promise, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))])
}

function isFullCrop(crop?: CropRect): boolean {
  if (!crop) return true
  return crop.x <= 0 && crop.y <= 0 && crop.width >= 0.999 && crop.height >= 0.999
}

async function waitForVideoSize(video: HTMLVideoElement, track: MediaStreamTrack): Promise<void> {
  if (video.videoWidth > 0 && video.videoHeight > 0) return
  await Promise.race([
    new Promise<void>((resolve) => {
      video.addEventListener('loadedmetadata', () => resolve(), { once: true })
    }),
    new Promise<void>((resolve) => {
      const started = Date.now()
      const tick = () => {
        const { width, height } = track.getSettings()
        if ((video.videoWidth > 0 && video.videoHeight > 0) || (width && height) || Date.now() - started > 2000) {
          resolve()
          return
        }
        window.setTimeout(tick, 50)
      }
      tick()
    }),
  ])
}

async function cropVideoStream(
  stream: MediaStream,
  crop: CropRect,
  frameRate: number,
): Promise<{ stream: MediaStream; setCrop: (next: CropRect) => void; stop: () => void }> {
  const track = stream.getVideoTracks()[0]
  if (!track) return { stream, setCrop: () => undefined, stop: () => undefined }
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.srcObject = stream
  await video.play().catch(() => undefined)
  await waitForVideoSize(video, track)
  let current = normalizeCrop(crop)
  const settings = track.getSettings()
  const canvas = document.createElement('canvas')
  const first = cropSourceRect(
    current,
    video.videoWidth || settings.width || 2,
    video.videoHeight || settings.height || 2,
    true,
  )
  // #region agent log
  fetch('http://127.0.0.1:7372/ingest/221d4602-0413-4652-acd5-4baac8a17e55',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'9a4680'},body:JSON.stringify({sessionId:'9a4680',runId:'post-fix',hypothesisId:'F',location:'engine.ts:cropVideoStream',message:'canvas source rect',data:{first,crop:current,video:{w:video.videoWidth,h:video.videoHeight,settingsW:settings.width,settingsH:settings.height}},timestamp:Date.now()})}).catch(()=>undefined)
  // #endregion
  canvas.width = Math.max(2, first.sw)
  canvas.height = Math.max(2, first.sh)
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true })
  const draw = () => {
    if (!ctx || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return false
    }
    const vw = video.videoWidth || settings.width || canvas.width
    const vh = video.videoHeight || settings.height || canvas.height
    if (vw < 2 || vh < 2) return false
    const rect = cropSourceRect(current, vw, vh, true)
    try {
      ctx.drawImage(video, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, canvas.width, canvas.height)
      return true
    } catch {
      return false
    }
  }
  await new Promise<void>((resolve) => {
    const started = Date.now()
    const tryDraw = () => {
      if (draw() || Date.now() - started > 1500) {
        resolve()
        return
      }
      window.setTimeout(tryDraw, 16)
    }
    tryDraw()
  })
  // Offscreen documents often skip rAF; a timer keeps the cropped canvas fed.
  const timer = window.setInterval(draw, Math.max(16, Math.round(1000 / Math.max(1, frameRate))))
  const out = canvas.captureStream(frameRate)
  for (const audio of stream.getAudioTracks()) out.addTrack(audio)
  return {
    stream: out,
    setCrop(next) {
      current = normalizeCrop(next)
      draw()
    },
    stop: () => {
      window.clearInterval(timer)
      video.srcObject = null
      out.getVideoTracks().forEach((item) => item.stop())
    },
  }
}

export async function startRecording(options: StartRecordingOptions): Promise<ActiveRecording> {
  const {
    id,
    source,
    video,
    extraAudio = [],
    monitorAudio = false,
    crop,
    fps = 30,
    format = 'webm',
    name,
    folderId,
    audio,
    onEnded,
  } = options
  const cropped = isFullCrop(crop) ? null : await cropVideoStream(video, crop!, fps)
  const sourceVideo = cropped?.stream ?? video
  const mimeType = pickMimeType((t) => MediaRecorder.isTypeSupported(t), format)
  const mixed = mixAudio([sourceVideo, ...extraAudio], monitorAudio ? video : null)
  const tracks = [...sourceVideo.getVideoTracks(), ...(mixed.track ? [mixed.track] : [])]
  const recorder = new MediaRecorder(new MediaStream(tracks), { mimeType })

  const createdAt = Date.now()
  let seq = 0
  let size = 0
  let writes: Promise<void> = Promise.resolve()
  let segmentStart = createdAt
  let accumulated = 0
  let stopping: Promise<RecordingMeta | null> | null = null
  const videoTrack = sourceVideo.getVideoTracks()[0]
  let snapshot: Promise<Snapshot> | null = null
  const snapshotTimer = setTimeout(() => {
    snapshot ??= snapshotTrack(videoTrack)
  }, THUMBNAIL_DELAY_MS)

  recorder.ondataavailable = (event) => {
    if (!event.data.size) return
    const chunk = event.data
    const index = seq++
    size += chunk.size
    writes = writes.then(() => appendChunk(id, index, chunk))
  }

  const stopTracks = () => {
    cropped?.stop()
    for (const stream of [video, ...extraAudio]) stream.getTracks().forEach((t) => t.stop())
    mixed.close()
  }

  const handle: ActiveRecording = {
    pause() {
      if (recorder.state !== 'recording') return
      recorder.pause()
      accumulated += Date.now() - segmentStart
    },
    resume() {
      if (recorder.state !== 'paused') return
      recorder.resume()
      segmentStart = Date.now()
    },
    setMicMuted(muted: boolean) {
      for (const stream of extraAudio) {
        for (const track of stream.getAudioTracks()) track.enabled = !muted
      }
    },
    setCrop(next) {
      cropped?.setCrop(next)
    },
    stop(stopOptions) {
      if (stopping) return stopping
      const save = stopOptions?.save !== false
      clearTimeout(snapshotTimer)
      const frame = withTimeout((snapshot ??= snapshotTrack(videoTrack)), STOP_SNAPSHOT_TIMEOUT_MS, {})
      stopping = new Promise<void>((resolve) => {
        if (recorder.state === 'inactive') {
          resolve()
          return
        }
        if (recorder.state === 'recording') accumulated += Date.now() - segmentStart
        recorder.onstop = () => resolve()
        recorder.stop()
      }).then(async () => {
        stopTracks()
        await writes
        if (!save) {
          await dropChunks(id).catch(() => undefined)
          return null
        }
        const snap = await frame
        const meta: RecordingMeta = {
          id,
          name: name || defaultRecordingName(createdAt),
          mimeType,
          source,
          createdAt,
          durationMs: accumulated,
          size,
          fps,
          folderId: folderId ?? null,
          audio: audio ?? { mic: extraAudio.length > 0, tabAudio: video.getAudioTracks().length > 0 },
          ...snap,
        }
        await saveMeta(meta)
        notifyRecordingsChanged()
        return meta
      })
      return stopping
    },
  }

  video.getVideoTracks()[0]?.addEventListener('ended', () => {
    void handle.stop().finally(() => onEnded?.())
  })

  recorder.start(TIMESLICE_MS)
  return handle
}
