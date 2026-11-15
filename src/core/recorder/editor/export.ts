import { pickMimeType } from '../mime'
import { repairVideoDuration, wait } from '../trim'
import type { CaptionCue, RecorderFormat } from '../types'
import { audioGainForClip, composeFrame, type ComposeSources } from './compose'
import { outputSize, sourceTimeMs } from './geometry'
import { projectDuration } from './model'
import type { EditorClip, EditorProject } from './types'

export interface ExportOptions {
  format?: RecorderFormat
  includeAudio?: boolean
  captions?: CaptionCue[]
  /** Mixed audio already tapped from the preview graph. */
  mixStream?: MediaStream
  onAudioGain?: (assetId: string, value: number) => void
  onProgress?: (ratio: number) => void
  signal?: AbortSignal
}

function clipAssetKey(clip: EditorClip): string {
  return clip.assetId ?? clip.id
}

async function syncElement(video: HTMLVideoElement, timeSec: number): Promise<void> {
  if (Math.abs(video.currentTime - timeSec) < 0.04) return
  video.currentTime = Math.max(0, timeSec)
  await wait(video, 'seeked')
}

export async function exportProject(
  project: EditorProject,
  sources: ComposeSources,
  options: ExportOptions = {},
): Promise<Blob> {
  const duration = projectDuration(project)
  const { width, height } = outputSize(project)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process this recording.')

  const fps = Math.max(15, Math.min(60, project.fps || 30))
  const canvasStream = canvas.captureStream(fps)
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()]
  let audioCtx: AudioContext | null = null
  const gains = new Map<string, GainNode>()

  const includeAudio = options.includeAudio !== false && !project.exportWithoutAudio
  if (includeAudio && options.mixStream?.getAudioTracks().length) {
    tracks.push(...options.mixStream.getAudioTracks().map((track) => track.clone()))
  } else if (includeAudio) {
    audioCtx = new AudioContext()
    const dest = audioCtx.createMediaStreamDestination()
    for (const [key, video] of sources.videos) {
      try {
        const sourceNode = audioCtx.createMediaElementSource(video)
        const gain = audioCtx.createGain()
        gain.gain.value = 0
        sourceNode.connect(gain)
        gain.connect(dest)
        gains.set(key, gain)
      } catch {
        // Element already connected from preview.
      }
    }
    const audioTrack = dest.stream.getAudioTracks()[0]
    if (audioTrack) tracks.push(audioTrack)
  }

  const mimeType = pickMimeType(
    (type) => MediaRecorder.isTypeSupported(type),
    options.format ?? 'webm',
  )
  const recorder = new MediaRecorder(new MediaStream(tracks), { mimeType })
  const chunks: Blob[] = []
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data)
  }
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve()
  })

  const started = performance.now()
  recorder.start(250)

  const visuals = [...sources.videos.values()]
  for (const video of visuals) {
    video.playsInline = true
    if (video.readyState < 1 && video.src) await wait(video, 'loadedmetadata').catch(() => undefined)
    await repairVideoDuration(video).catch(() => undefined)
  }

  await new Promise<void>((resolve, reject) => {
    const tick = async () => {
      if (options.signal?.aborted) {
        reject(new DOMException('Export cancelled', 'AbortError'))
        return
      }
      const elapsed = performance.now() - started
      const timeMs = Math.min(duration, elapsed)
      const active = project.clips.filter((clip) => clip.kind === 'video' || clip.kind === 'audio')
      await Promise.all(
        active.map(async (clip) => {
          const key = clipAssetKey(clip)
          const video = sources.videos.get(key)
          if (!video) return
          const gainValue = audioGainForClip(clip, timeMs)
          const gain = gains.get(key)
          if (gain) gain.gain.value = gainValue
          options.onAudioGain?.(key, gainValue)
          if (timeMs >= clip.startMs && timeMs < clip.endMs) {
            const target = sourceTimeMs(clip, timeMs) / 1000
            if (video.paused) {
              await syncElement(video, target)
              await video.play().catch(() => undefined)
            } else if (Math.abs(video.currentTime - target) > 0.35) {
              await syncElement(video, target)
            }
          } else if (!video.paused) {
            video.pause()
          }
        }),
      )
      composeFrame(ctx, project, timeMs, { ...sources, captions: options.captions ?? sources.captions })
      options.onProgress?.(Math.min(1, timeMs / Math.max(1, duration)))
      if (timeMs >= duration) {
        resolve()
        return
      }
      requestAnimationFrame(() => {
        void tick()
      })
    }
    void tick()
  })

  if (recorder.state !== 'inactive') recorder.stop()
  await stopped
  canvasStream.getTracks().forEach((track) => track.stop())
  tracks.forEach((track) => track.stop())
  visuals.forEach((video) => video.pause())
  await audioCtx?.close().catch(() => undefined)
  return new Blob(chunks, { type: mimeType })
}
