import { pickMimeType } from './mime'
import type { RecorderFormat } from './types'

export interface TrimOptions {
  startMs: number
  endMs: number
  mute?: boolean
  volume?: number
  scale?: number
  format?: RecorderFormat
  onProgress?: (ratio: number) => void
}

export function wait(video: HTMLVideoElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const ok = () => {
      video.removeEventListener(event, ok)
      video.removeEventListener('error', fail)
      resolve()
    }
    const fail = () => {
      video.removeEventListener(event, ok)
      video.removeEventListener('error', fail)
      reject(video.error ?? new Error('Video failed to load'))
    }
    video.addEventListener(event, ok, { once: true })
    video.addEventListener('error', fail, { once: true })
  })
}

/** MediaRecorder WebM files lack a duration header; seeking far forces Chrome to compute it. */
export function repairVideoDuration(video: HTMLVideoElement): Promise<void> {
  if (Number.isFinite(video.duration) && video.duration > 0 && video.duration < 1e6) return Promise.resolve()
  return new Promise((resolve) => {
    const onUpdate = () => {
      video.removeEventListener('timeupdate', onUpdate)
      video.currentTime = 0
      resolve()
    }
    video.addEventListener('timeupdate', onUpdate)
    video.currentTime = 1e101
  })
}

export async function transcodeRecording(blob: Blob, options: TrimOptions): Promise<Blob> {
  const startMs = Math.max(0, options.startMs)
  const endMs = Math.max(startMs + 120, options.endMs)
  const scale = Math.min(1, Math.max(0.25, options.scale ?? 1))
  const volume = options.mute ? 0 : Math.min(2, Math.max(0, options.volume ?? 1))
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.src = URL.createObjectURL(blob)
  await wait(video, 'loadedmetadata')
  await repairVideoDuration(video)
  video.currentTime = startMs / 1000
  await wait(video, 'seeked')

  const width = Math.max(2, Math.round((video.videoWidth || 1280) * scale))
  const height = Math.max(2, Math.round((video.videoHeight || 720) * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process this recording.')

  const fps = 30
  const canvasStream = canvas.captureStream(fps)
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()]
  let audioCtx: AudioContext | null = null
  if (volume > 0) {
    audioCtx = new AudioContext()
    const source = audioCtx.createMediaElementSource(video)
    const gain = audioCtx.createGain()
    gain.gain.value = volume
    const dest = audioCtx.createMediaStreamDestination()
    source.connect(gain)
    gain.connect(dest)
    const audioTrack = dest.stream.getAudioTracks()[0]
    if (audioTrack) tracks.push(audioTrack)
  }

  const mimeType = pickMimeType(
    (type) => MediaRecorder.isTypeSupported(type),
    options.format ?? (blob.type.startsWith('video/mp4') ? 'mp4' : 'webm'),
  )
  const recorder = new MediaRecorder(new MediaStream(tracks), { mimeType })
  const chunks: Blob[] = []
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data)
  }

  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve()
  })
  recorder.start(250)
  await video.play()

  await new Promise<void>((resolve) => {
    const draw = () => {
      ctx.drawImage(video, 0, 0, width, height)
      const current = video.currentTime * 1000
      const span = Math.max(1, endMs - startMs)
      options.onProgress?.(Math.min(1, (current - startMs) / span))
      if (current >= endMs || video.ended || video.paused) {
        video.pause()
        resolve()
        return
      }
      requestAnimationFrame(draw)
    }
    draw()
  })

  if (recorder.state !== 'inactive') recorder.stop()
  await stopped
  URL.revokeObjectURL(video.src)
  canvasStream.getTracks().forEach((track) => track.stop())
  tracks.forEach((track) => track.stop())
  await audioCtx?.close().catch(() => undefined)
  return new Blob(chunks, { type: mimeType })
}
