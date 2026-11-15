import type { RecorderFormat } from './types'

const MP4_CANDIDATES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'] as const
const WEBM_CANDIDATES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] as const

export function recorderFormatSupported(
  format: RecorderFormat,
  isSupported: (type: string) => boolean = defaultIsTypeSupported,
): boolean {
  const list = format === 'mp4' ? MP4_CANDIDATES : WEBM_CANDIDATES
  return list.some((type) => isSupported(type))
}

function defaultIsTypeSupported(type: string): boolean {
  return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)
}

export function pickMimeType(
  isSupported: (type: string) => boolean,
  prefer: RecorderFormat = 'webm',
): string {
  const ordered = prefer === 'mp4' ? [...MP4_CANDIDATES, ...WEBM_CANDIDATES] : [...WEBM_CANDIDATES, ...MP4_CANDIDATES]
  for (const type of ordered) {
    if (isSupported(type)) return type
  }
  return 'video/webm'
}

export function extensionForMime(mimeType: string): 'mp4' | 'webm' {
  return mimeType.startsWith('video/mp4') ? 'mp4' : 'webm'
}

export function baseMime(mimeType: string): string {
  return mimeType.split(';')[0]
}
