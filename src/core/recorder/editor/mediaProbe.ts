import type { EditorAssetKind } from './types'

export function kindFromFile(file: File): EditorAssetKind {
  if (file.type.startsWith('audio/')) return 'audio'
  if (file.type === 'image/gif') return 'gif'
  if (file.type.startsWith('image/')) return 'image'
  return 'video'
}

function waitMedia(el: HTMLMediaElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const ok = () => {
      el.removeEventListener(event, ok)
      el.removeEventListener('error', fail)
      resolve()
    }
    const fail = () => {
      el.removeEventListener(event, ok)
      el.removeEventListener('error', fail)
      reject(new Error('Unsupported media file'))
    }
    el.addEventListener(event, ok, { once: true })
    el.addEventListener('error', fail, { once: true })
  })
}

export async function probeMediaFile(file: File): Promise<{ durationMs?: number; width?: number; height?: number }> {
  const kind = kindFromFile(file)
  const url = URL.createObjectURL(file)
  try {
    if (kind === 'image') {
      const image = new Image()
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error('Unsupported image file'))
        image.src = url
      })
      return { width: image.naturalWidth, height: image.naturalHeight }
    }
    const media = document.createElement(kind === 'audio' ? 'audio' : 'video')
    media.preload = 'metadata'
    media.src = url
    await waitMedia(media, 'loadedmetadata')
    const durationMs = Number.isFinite(media.duration) && media.duration > 0 && media.duration < 1e6 ? media.duration * 1000 : undefined
    const width = media instanceof HTMLVideoElement ? media.videoWidth || undefined : undefined
    const height = media instanceof HTMLVideoElement ? media.videoHeight || undefined : undefined
    return { durationMs, width, height }
  } finally {
    URL.revokeObjectURL(url)
  }
}
