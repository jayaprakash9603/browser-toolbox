import { frameUrlsMatch } from '@/core/webNotes/frames'

export interface ClientRectBox {
  left: number
  top: number
  width: number
  height: number
}

function collectIframes(root: Document | ShadowRoot = document): HTMLIFrameElement[] {
  const found = [...root.querySelectorAll('iframe')]
  const nested: HTMLIFrameElement[] = []
  for (const iframe of found) {
    try {
      const doc = iframe.contentDocument
      if (doc) nested.push(...collectIframes(doc))
    } catch {
      /* cross-origin */
    }
  }
  return [...found, ...nested]
}

export function iframeMatchesFrameUrl(iframe: HTMLIFrameElement, frameUrl: string): boolean {
  const src = iframe.getAttribute('src') || iframe.src
  if (src) {
    try {
      if (frameUrlsMatch(new URL(src, location.href).href, frameUrl)) return true
    } catch {
      if (frameUrlsMatch(src, frameUrl)) return true
    }
  }
  try {
    const href = iframe.contentWindow?.location.href
    if (href && frameUrlsMatch(href, frameUrl)) return true
  } catch {
    /* cross-origin */
  }
  return false
}

export function findEmbeddingIframe(
  frameUrl: string,
  point?: { x: number; y: number },
  root: Document | ShadowRoot = document,
): HTMLIFrameElement | null {
  const matches = collectIframes(root).filter((frame) => iframeMatchesFrameUrl(frame, frameUrl))
  if (matches.length === 0) return null
  if (matches.length === 1 || !point) return matches[0] ?? null
  const hit = matches.find((frame) => {
    const box = frame.getBoundingClientRect()
    return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom
  })
  return hit ?? matches[0] ?? null
}

export function mapFrameRectToTop(iframe: HTMLIFrameElement, rect: ClientRectBox): ClientRectBox {
  const box = iframe.getBoundingClientRect()
  const scaleX = iframe.clientWidth > 0 ? box.width / iframe.clientWidth : 1
  const scaleY = iframe.clientHeight > 0 ? box.height / iframe.clientHeight : 1
  return {
    left: box.left + rect.left * scaleX,
    top: box.top + rect.top * scaleY,
    width: rect.width * scaleX,
    height: rect.height * scaleY,
  }
}
