import type { WebNoteAnchor, WebNoteComment } from './types'

export function isWebNotesTopFrame(): boolean {
  try {
    return window === window.top
  } catch {
    return false
  }
}

export function normalizeFrameUrl(raw: string): string {
  try {
    const url = new URL(raw)
    url.hash = ''
    if (!url.pathname) url.pathname = '/'
    return url.href
  } catch {
    return raw
  }
}

export function frameUrlsMatch(left: string, right: string): boolean {
  return normalizeFrameUrl(left) === normalizeFrameUrl(right)
}

export function commentBelongsToFrame(
  comment: Pick<WebNoteComment, 'anchor'>,
  frameHref: string,
  isTop: boolean,
): boolean {
  const url = comment.anchor?.frameUrl
  if (!url) return isTop
  return frameUrlsMatch(url, frameHref)
}

export function stampFrameAnchor(
  anchor: WebNoteAnchor,
  frameHref = location.href,
  isTop = isWebNotesTopFrame(),
): WebNoteAnchor {
  if (isTop) return anchor
  return { ...anchor, frameUrl: frameHref, frameSrc: frameHref }
}

export type WebNoteFrameSelectionIntent = 'toolbar' | 'add-comment' | 'add-note' | 'clear'

export interface WebNoteFrameSelectionPayload {
  intent: WebNoteFrameSelectionIntent
  text: string
  rect: { left: number; top: number; width: number; height: number }
  anchor: WebNoteAnchor
  frameUrl: string
}
