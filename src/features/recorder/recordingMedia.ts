import { safeFileName } from '@/core/recorder/format'
import { baseMime, extensionForMime } from '@/core/recorder/mime'
import type { RecordingMeta } from '@/core/recorder/types'

export function fileFor(meta: RecordingMeta, blob: Blob): File {
  return new File([blob], `${safeFileName(meta.name)}.${extensionForMime(meta.mimeType)}`, {
    type: baseMime(meta.mimeType),
  })
}

export function localRecordingUrl(id: string): string {
  return chrome.runtime.getURL(`recording.html?id=${encodeURIComponent(id)}`)
}

export function libraryPathWithoutPreview(pathname: string, search: string, hash = ''): string {
  const next = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  next.delete('id')
  next.delete('edit')
  next.delete('rename')
  const value = next.toString()
  return `${pathname}${value ? `?${value}` : ''}${hash}`
}

/** MediaRecorder WebM files lack a duration header; seeking far forces Chrome to compute it. */
export function fixInfiniteDuration(video: HTMLVideoElement): void {
  if (Number.isFinite(video.duration) && video.duration > 0 && video.duration < 1e6) return
  const onUpdate = () => {
    video.removeEventListener('timeupdate', onUpdate)
    video.currentTime = 0
  }
  video.addEventListener('timeupdate', onUpdate)
  video.currentTime = 1e101
}

export function downloadRecording(meta: RecordingMeta, blob: Blob): void {
  const file = fileFor(meta, blob)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export async function shareRecording(meta: RecordingMeta, blob: Blob): Promise<'shared' | 'exported' | 'cancelled'> {
  const file = fileFor(meta, blob)
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name })
      return 'shared'
    } catch {
      return 'cancelled'
    }
  }
  downloadRecording(meta, blob)
  return 'exported'
}
