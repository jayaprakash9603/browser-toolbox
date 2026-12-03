import { WEB_NOTES_HOST_ID, WEB_NOTES_MESSAGE_SOURCE, WEB_NOTES_Z_INDEX } from '@/core/webNotes/constants'
import type { WebNoteHitRect } from '@/core/webNotes/types'

import { syncWebNotesHitPads } from './hitPads'

/**
 * Mounts `#one-panel-web-notes-host` directly from the content script isolated world so
 * selection toolbars and comments work without requiring background `executeScript` host access.
 * Shares the exact DOM and postMessage contract of `public/inject/web-notes.js`.
 */
/** `URL.origin` is opaque ("null") for `chrome-extension:` outside Chromium, so read scheme + host directly. */
export function urlOrigin(url: string): string {
  return /^[a-z][a-z0-9+.-]*:\/\/[^/?#]+/i.exec(url)?.[0] ?? ''
}

const HOST_OWNER = `wn-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`

/** Hosts left by an older content-script context (extension reload) or the legacy injector are not ours. */
export function isOwnedWebNotesHost(element: Element | null): boolean {
  return Boolean(element && element.getAttribute('data-owner') === HOST_OWNER)
}

export function removeForeignWebNotesHost(): void {
  const existing = document.getElementById(WEB_NOTES_HOST_ID)
  if (existing && !isOwnedWebNotesHost(existing)) existing.remove()
}

export function removeOwnedWebNotesHost(): void {
  const existing = document.getElementById(WEB_NOTES_HOST_ID)
  if (isOwnedWebNotesHost(existing)) existing?.remove()
}

export function mountWebNotesHost(src: string, initialPointer?: { x: number; y: number }): HTMLIFrameElement | null {
  const existing = document.getElementById(WEB_NOTES_HOST_ID)
  if (existing) {
    const frame = existing.shadowRoot?.querySelector('iframe') ?? null
    if (frame && src && frame.getAttribute('src') !== src) frame.setAttribute('src', src)
    return frame
  }

  const root = document.documentElement ?? document.body
  if (!root) return null

  const frameOrigin = urlOrigin(src)

  const host = document.createElement('div')
  host.id = WEB_NOTES_HOST_ID
  host.setAttribute('data-one-panel', 'web-notes')
  host.setAttribute('data-owner', HOST_OWNER)
  host.style.cssText =
    `all:initial;display:block;box-sizing:border-box;position:fixed;top:0;left:0;width:100vw;height:100vh;height:100dvh;` +
    `z-index:${WEB_NOTES_Z_INDEX};pointer-events:none;overflow:hidden;background:transparent`

  const shadow = host.attachShadow({ mode: 'open' })
  const wrap = document.createElement('div')
  wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'

  const iframe = document.createElement('iframe')
  iframe.setAttribute('allowtransparency', 'true')
  iframe.title = 'Page Comments'
  iframe.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;pointer-events:none;color-scheme:none;z-index:2'
  if (src) iframe.src = src

  wrap.appendChild(iframe)
  shadow.appendChild(wrap)
  root.appendChild(host)

  let hits: WebNoteHitRect[] = []
  let selecting = false
  let lastX = initialPointer ? initialPointer.x : -1
  let lastY = initialPointer ? initialPointer.y : -1

  const pointInHit = (x: number, y: number): boolean =>
    hits.some((r) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h)

  const releaseIframe = (): void => {
    selecting = false
    iframe.style.pointerEvents = 'none'
  }

  const applyPointer = (x: number, y: number): void => {
    lastX = x
    lastY = y
    iframe.style.pointerEvents = !selecting && x >= 0 && y >= 0 && pointInHit(x, y) ? 'auto' : 'none'
  }

  const onPadEnter = (): void => {
    if (selecting || detached()) return
    iframe.style.pointerEvents = 'auto'
  }

  const pageTarget = (x: number, y: number): Element | null => {
    let stack: (Element | null)[] = []
    try {
      if (typeof document.elementsFromPoint === 'function') stack = document.elementsFromPoint(x, y)
      else if (typeof document.elementFromPoint === 'function') stack = [document.elementFromPoint(x, y)]
    } catch {
      return null
    }
    for (const el of stack) {
      if (!el) continue
      if (el.id === WEB_NOTES_HOST_ID || el.closest?.(`#${WEB_NOTES_HOST_ID}`)) continue
      if (el === host || shadow.contains(el)) continue
      return el
    }
    return null
  }

  const replayPointer = (x: number, y: number): void => {
    releaseIframe()
    const node = pageTarget(x, y)
    if (!node) return
    const down: PointerEventInit = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
      button: 0,
      buttons: 1,
      pointerId: 1,
      pointerType: 'mouse',
    }
    const up: PointerEventInit = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
      button: 0,
      buttons: 0,
      pointerId: 1,
      pointerType: 'mouse',
    }
    try {
      if (typeof PointerEvent === 'function') {
        node.dispatchEvent(new PointerEvent('pointerdown', down))
        node.dispatchEvent(new PointerEvent('pointerup', up))
      }
      node.dispatchEvent(new MouseEvent('mousedown', down))
      node.dispatchEvent(new MouseEvent('mouseup', up))
      node.dispatchEvent(new MouseEvent('click', up))
    } catch {
      /* synthetic replay is best-effort */
    }
  }

  const detached = (): boolean => {
    if (host.isConnected) return false
    teardownListeners()
    return true
  }

  const onMouseDown = (event: MouseEvent): void => {
    if (detached() || event.button !== 0) return
    if (pointInHit(event.clientX, event.clientY)) {
      selecting = false
      return
    }
    selecting = true
    iframe.style.pointerEvents = 'none'
  }

  const onMouseUp = (event: MouseEvent): void => {
    if (detached()) return
    selecting = false
    applyPointer(event.clientX, event.clientY)
  }

  const onMouseMove = (event: MouseEvent): void => {
    if (detached()) return
    applyPointer(event.clientX, event.clientY)
  }

  const onMessage = (event: MessageEvent): void => {
    if (detached()) return
    if (frameOrigin && event.origin !== frameOrigin) return
    const data = event.data as {
      source?: string
      action?: string
      rects?: WebNoteHitRect[]
      payload?: { x?: number; y?: number }
    } | null
    if (!data || data.source !== WEB_NOTES_MESSAGE_SOURCE) return
    if (data.action === 'hits' && Array.isArray(data.rects)) {
      hits = data.rects
      syncWebNotesHitPads(wrap, hits, onPadEnter)
      if (lastX >= 0 && lastY >= 0) applyPointer(lastX, lastY)
      return
    }
    if (data.action === 'pointer' && data.payload) {
      applyPointer(Number(data.payload.x) || 0, Number(data.payload.y) || 0)
      return
    }
    if (data.action === 'blank' && data.payload) {
      replayPointer(Number(data.payload.x) || 0, Number(data.payload.y) || 0)
      return
    }
    if (data.action === 'close') {
      teardownListeners()
      host.remove()
    }
  }

  const teardownListeners = (): void => {
    document.removeEventListener('mousedown', onMouseDown, true)
    document.removeEventListener('mouseup', onMouseUp, true)
    document.removeEventListener('mousemove', onMouseMove)
    iframe.removeEventListener('pointerleave', releaseIframe)
    window.removeEventListener('message', onMessage)
  }

  document.addEventListener('mousedown', onMouseDown, true)
  document.addEventListener('mouseup', onMouseUp, true)
  document.addEventListener('mousemove', onMouseMove, { passive: true })
  iframe.addEventListener('pointerleave', releaseIframe)
  window.addEventListener('message', onMessage)

  return iframe
}
