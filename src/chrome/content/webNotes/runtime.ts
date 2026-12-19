import { sendMessage } from '@/core/messaging'
import {
  DEFAULT_WEB_NOTES_SETTINGS,
  WEB_NOTES_HOST_ID,
  WEB_NOTES_HOST_SOURCE,
  WEB_NOTES_MESSAGE_SOURCE,
  commentBelongsToFrame,
  createComment,
  createPageRecord,
  selectionToolbarAllowed,
  fingerprintPage,
  isExcludedHost,
  watchWebNotes,
} from '@/core/webNotes'
import { authorFromSettings, isFeatureActive } from '@/core/webNotes/settings'
import type {
  ResolvedAnchor,
  WebNoteAnchor,
  WebNoteComment,
  WebNoteIntent,
  WebNotePage,
  WebNoteSettings,
} from '@/core/webNotes/types'
import type { WebNoteFrameSelectionIntent } from '@/core/webNotes/frames'

import {
  applyNativeCommentSelection,
  clearHighlights,
  clearProgrammaticCommentSelection,
  getDocumentTextMap,
  hitResolvedComment,
  invalidateDocumentTextMap,
  isWebNotesOwnedNode,
  paintResolved,
  refreshResolvedRects,
  resolveComments,
  scrollRangeIntoView,
} from './highlights'
import {
  isOwnedWebNotesHost,
  mountWebNotesHost,
  removeForeignWebNotesHost,
  removeOwnedWebNotesHost,
  urlOrigin,
} from './hostMount'
import { findEmbeddingIframe, mapFrameRectToTop } from './frameGeometry'
import { getWebNotesContextPointer, setWebNotesContextPointer } from './ownership'
import { captureLocation, captureSelection, captureSelectionFromText, measureLiveRange } from './selection'

interface PageState {
  settings: WebNoteSettings
  page: WebNotePage | null
  comments: WebNoteComment[]
  unsupported: boolean
  incognito?: boolean
}

type NavigationTarget = EventTarget & { addEventListener: EventTarget['addEventListener'] }

const SELECTION_KEYS = new Set(['Shift', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'a', 'A'])
const DEBUG = import.meta.env.DEV && import.meta.env.MODE !== 'test'

let watcherStop: (() => void) | null = null
let listening = false
let lastUrl = location.href
let routePoll: number | null = null
let observer: MutationObserver | null = null
let mutationTimer: number | null = null
let scrollFrame: number | null = null
let state: PageState | null = null
let loading: { url: string; promise: Promise<PageState> } | null = null
let loadSeq = 0
let activeId: string | null = null
type AnchorTrack = { kind: 'range'; range: Range } | { kind: 'document'; x: number; y: number }

let composerOpen = false
let trackedAnchor: AnchorTrack | null = null
let lastResolved: ResolvedAnchor[] = []
let rectsDirty = false
let lastPointer = { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 3) }
let pointerDown = { x: 0, y: 0 }
let pointerSelecting = false
let hoverId: string | null = null
let overlayReady = false
const pendingToOverlay: Record<string, unknown>[] = []
const cleanups: Array<() => void> = []

function debug(...args: unknown[]): void {
  if (DEBUG) console.debug('[WebNotes]', ...args)
}

function orphaned(): boolean {
  try {
    return !chrome.runtime?.id
  } catch {
    return true
  }
}

function extensionOrigin(): string {
  try {
    return urlOrigin(chrome.runtime.getURL('web-notes.html'))
  } catch {
    return ''
  }
}

export function recordWebNotesContextPointer(x: number, y: number): void {
  lastPointer = { x, y }
  setWebNotesContextPointer(window, x, y)
}

function overlayHost(): HTMLElement | null {
  return document.getElementById(WEB_NOTES_HOST_ID)
}

function overlayFrame(): HTMLIFrameElement | null {
  return overlayHost()?.shadowRoot?.querySelector('iframe') ?? null
}

function deliverToOverlay(payload: Record<string, unknown>): void {
  overlayFrame()?.contentWindow?.postMessage({ source: WEB_NOTES_HOST_SOURCE, ...payload }, extensionOrigin() || '*')
}

function queueForOverlay(payload: Record<string, unknown>): void {
  if (payload.action === 'state' || payload.action === 'toolbar' || payload.action === 'anchor') {
    const idx = pendingToOverlay.findIndex((item) => item.action === payload.action)
    if (idx >= 0) pendingToOverlay.splice(idx, 1)
  }
  pendingToOverlay.push(payload)
}

function postToOverlay(payload: Record<string, unknown>): void {
  const frame = overlayFrame()
  if (!frame?.contentWindow) {
    queueForOverlay(payload)
    return
  }
  if (!overlayReady) {
    queueForOverlay(payload)
    deliverToOverlay({ action: 'ping' })
    return
  }
  deliverToOverlay(payload)
}

function flushOverlayQueue(): void {
  overlayReady = true
  const queued = pendingToOverlay.splice(0)
  applyVisuals()
  for (const payload of queued) {
    if (payload.action === 'state') continue
    deliverToOverlay(payload)
  }
}

function listen(
  target: EventTarget,
  type: string,
  handler: EventListener,
  options?: boolean | AddEventListenerOptions,
): void {
  target.addEventListener(type, handler, options)
  cleanups.push(() => target.removeEventListener(type, handler, options))
}

function trackForRect(rect: { left: number; top: number }, range: Range | null = null): AnchorTrack {
  if (range) return { kind: 'range', range }
  return { kind: 'document', x: rect.left + window.scrollX, y: rect.top + window.scrollY }
}

function trackedAnchorRect(track: AnchorTrack): { left: number; top: number; width: number; height: number } | null {
  if (track.kind === 'document') {
    return { left: track.x - window.scrollX, top: track.y - window.scrollY, width: 0, height: 0 }
  }
  return measureLiveRange(track.range)
}

function postTrackedAnchor(): void {
  if (!trackedAnchor || !overlayFrame()) return
  const rect = trackedAnchorRect(trackedAnchor)
  if (rect) postToOverlay({ action: 'anchor', payload: { rect } })
}

function isPageEligible(next: PageState): boolean {
  if (next.unsupported || !isFeatureActive(next.settings, Boolean(next.incognito))) return false
  try {
    const host = new URL(location.href).hostname
    if (host && isExcludedHost(host, next.settings.excludedDomains)) return false
  } catch {
    return false
  }
  return true
}

function loadState(): Promise<PageState> {
  const url = location.href
  if (loading?.url === url) return loading.promise
  const seq = ++loadSeq
  const promise = (async () => {
    const loaded = await sendMessage<PageState>({
      type: 'WEB_NOTES_GET_STATE',
      url,
      title: document.title,
    })
    const settings = loaded?.settings ?? DEFAULT_WEB_NOTES_SETTINGS
    const next: PageState = {
      settings,
      page: loaded?.page ?? createPageRecord(url, document.title, settings.urlMatchingMode),
      comments: loaded?.comments ?? [],
      unsupported: loaded ? loaded.unsupported : !/^(https?|file):/i.test(url),
      incognito: loaded?.incognito,
    }
    if (seq === loadSeq || !state) state = next
    return state
  })().finally(() => {
    if (loading?.promise === promise) loading = null
  })
  loading = { url, promise }
  return promise
}

function liveComments(): WebNoteComment[] {
  return (state?.comments ?? []).filter((item) => !item.isDeleted)
}

function commentsForThisDocument(): WebNoteComment[] {
  return liveComments().filter((item) => commentBelongsToFrame(item, location.href, true))
}

function syncChildFrames(nextActiveId: string | null = activeId): void {
  void sendMessage({ type: 'WEB_NOTES_FRAME_SYNC', activeId: nextActiveId })
}

function markerPayload(resolved: ResolvedAnchor[] = lastResolved): { id: string; x: number; y: number }[] {
  return resolved
    .filter((item) => item.documentX != null && item.documentY != null)
    .map((item) => ({
      id: item.commentId,
      x: (item.documentX ?? 0) - window.scrollX,
      y: (item.documentY ?? 0) - window.scrollY,
    }))
}

function commentsOnPage(): boolean {
  return Boolean(state?.settings.inPageCommentsVisible)
}

function wantsOverlay(): boolean {
  if (!state) return false
  if (selectionToolbarAllowed(state.settings)) return true
  if (state.settings.floatingSidebarEnabled && commentsOnPage()) return true
  return commentsOnPage() && liveComments().length > 0
}

function overlaySnapshot(extra?: Record<string, unknown>): Record<string, unknown> {
  return {
    settings: state?.settings ?? DEFAULT_WEB_NOTES_SETTINGS,
    page: state?.page ?? null,
    comments: state?.comments ?? [],
    markers: commentsOnPage() ? markerPayload() : [],
    activeId,
    url: location.href,
    title: document.title,
    unsupported: Boolean(state?.unsupported),
    ...extra,
  }
}

function applyVisuals(): void {
  if (!state) return
  if (!isPageEligible(state)) {
    resetSelectionLifecycle()
    clearHighlights()
    lastResolved = []
    if (overlayFrame()) postToOverlay({ action: 'state', payload: overlaySnapshot() })
    return
  }
  const visible = commentsOnPage()
  if (!visible) {
    activeId = null
    hoverId = null
    resetSelectionLifecycle()
  }
  const targets = visible ? commentsForThisDocument() : []
  if (targets.length > 0) {
    if (!observer) invalidateDocumentTextMap()
    lastResolved = resolveComments(targets, state.settings, getDocumentTextMap())
    rectsDirty = false
    paintResolved(lastResolved, state.settings, null, null)
    const needs = new Set(lastResolved.filter((item) => item.needsReattach).map((item) => item.commentId))
    const checked = new Set(lastResolved.map((item) => item.commentId))
    state.comments = state.comments.map((comment) =>
      checked.has(comment.id) && comment.needsReattach !== needs.has(comment.id)
        ? { ...comment, needsReattach: needs.has(comment.id) }
        : comment,
    )
  } else {
    clearHighlights()
    lastResolved = []
  }
  if (visible && activeId && state.settings.highlightActive !== false) {
    applyNativeCommentSelection(activeId)
  } else {
    clearProgrammaticCommentSelection()
  }
  if (!visible && hoverId) {
    hoverId = null
    if (overlayFrame()) postToOverlay({ action: 'hover', payload: { id: null } })
  }
  if (overlayFrame() || pendingToOverlay.length > 0) {
    postToOverlay({ action: 'state', payload: overlaySnapshot() })
  }
  syncObserver()
  syncChildFrames()
}

async function ensureOverlay(intent: WebNoteIntent = 'boot'): Promise<void> {
  if (!overlayFrame()) {
    overlayReady = false
    try {
      if (mountWebNotesHost(chrome.runtime.getURL('web-notes.html'), lastPointer)) debug('Floating icon mounted')
    } catch {
      /* fall back to background injection below */
    }
  }
  if (!overlayFrame()) {
    await sendMessage({ type: 'WEB_NOTES_ENSURE_OVERLAY', intent })
  }
}

function hideToolbar(): void {
  if (!composerOpen) trackedAnchor = null
  if (overlayFrame()) postToOverlay({ action: 'toolbar', payload: null })
}

function releaseOverlayFocus(): void {
  const host = overlayHost()
  if (host && document.activeElement === host) {
    overlayFrame()?.blur()
    window.focus()
  }
}

function resetSelectionLifecycle(): void {
  composerOpen = false
  trackedAnchor = null
  if (overlayFrame()) {
    postToOverlay({ action: 'cancel' })
    postToOverlay({ action: 'toolbar', payload: null })
  }
  debug('Selection lifecycle reset')
}

function paintFocus(): void {
  if (!state) return
  if (!commentsOnPage() && !activeId) {
    clearHighlights()
    return
  }
  if (activeId && !lastResolved.some((item) => item.commentId === activeId)) {
    applyVisuals()
    return
  }
  paintResolved(lastResolved, state.settings, null, null)
  if (commentsOnPage() && activeId && state.settings.highlightActive !== false) {
    applyNativeCommentSelection(activeId)
  } else {
    clearProgrammaticCommentSelection()
  }
}

function clearActive(): void {
  if (!activeId) return
  activeId = null
  clearProgrammaticCommentSelection()
  paintFocus()
  if (overlayFrame()) postToOverlay({ action: 'select', payload: { id: null } })
}

function onSelection(): void {
  if (orphaned()) {
    shutdownOrphan()
    return
  }
  if (!state) {
    void bootWebNotes('boot').then(() => {
      if (state) onSelection()
    })
    return
  }
  if (!isPageEligible(state)) {
    hideToolbar()
    return
  }
  if (!selectionToolbarAllowed(state.settings)) {
    hideToolbar()
    return
  }
  const captured = captureSelection()
  if (!captured) {
    hideToolbar()
    return
  }
  debug('Selection detected', captured.text.length)
  clearActive()
  composerOpen = false
  trackedAnchor = captured.range ? { kind: 'range', range: captured.range } : null
  void ensureOverlay('boot').then(() => {
    debug('Anchor captured', captured.anchor.startOffset, captured.anchor.endOffset)
    postToOverlay({
      action: 'toolbar',
      payload: {
        text: captured.text,
        rect: captured.rect,
        anchor: captured.anchor,
      },
    })
  })
}

function mutationIsOurs(mutation: MutationRecord): boolean {
  if (isWebNotesOwnedNode(mutation.target)) return true
  if (mutation.type !== 'childList') return false
  const nodes = [...mutation.addedNodes, ...mutation.removedNodes]
  return nodes.length > 0 && nodes.every((node) => isWebNotesOwnedNode(node) || (node instanceof Element && node.id === WEB_NOTES_HOST_ID))
}

function syncObserver(): void {
  const needed = composerOpen || Boolean(activeId) || (commentsOnPage() && commentsForThisDocument().length > 0)
  if (!needed) {
    observer?.disconnect()
    observer = null
    return
  }
  if (observer) return
  observer = new MutationObserver((mutations) => {
    if (mutations.every(mutationIsOurs)) return
    if (mutationTimer != null) return
    mutationTimer = window.setTimeout(() => {
      mutationTimer = null
      invalidateDocumentTextMap()
      applyVisuals()
    }, 250)
  })
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true })
}

function onRoute(): void {
  if (location.href === lastUrl) return
  lastUrl = location.href
  debug('Route changed', lastUrl)
  activeId = null
  hoverId = null
  resetSelectionLifecycle()
  invalidateDocumentTextMap()
  void loadState().then((next) => {
    if (!isPageEligible(next)) {
      deactivate()
      return
    }
    applyVisuals()
    if (overlayFrame()) postToOverlay({ action: 'route', payload: { url: location.href, title: document.title } })
  })
}

function watchRoutes(): void {
  listen(window, 'popstate', onRoute)
  listen(window, 'hashchange', onRoute)
  const navigation = (window as Window & { navigation?: NavigationTarget }).navigation
  if (navigation && typeof navigation.addEventListener === 'function') {
    listen(navigation, 'navigatesuccess', onRoute)
    listen(navigation, 'navigate', () => window.setTimeout(onRoute, 0))
    return
  }
  routePoll = window.setInterval(onRoute, 1000)
}

function deactivate(): void {
  for (const stop of cleanups) stop()
  cleanups.length = 0
  if (routePoll != null) window.clearInterval(routePoll)
  routePoll = null
  if (mutationTimer != null) window.clearTimeout(mutationTimer)
  mutationTimer = null
  if (scrollFrame != null) window.cancelAnimationFrame(scrollFrame)
  scrollFrame = null
  observer?.disconnect()
  observer = null
  listening = false
  composerOpen = false
  pointerSelecting = false
  overlayReady = false
  pendingToOverlay.length = 0
  lastResolved = []
  activeId = null
  hoverId = null
  removeOwnedWebNotesHost()
  clearHighlights()
  invalidateDocumentTextMap()
  watcherStop?.()
  watcherStop = null
}

function shutdownOrphan(): void {
  deactivate()
  watcherStop?.()
  watcherStop = null
}

function pointerMoved(mouse: MouseEvent): boolean {
  return Math.hypot(mouse.clientX - pointerDown.x, mouse.clientY - pointerDown.y) > 4
}

function hoverPayload(id: string): Record<string, unknown> {
  const item = lastResolved.find((entry) => entry.commentId === id)
  const rect = item?.rects[0]
  return rect
    ? { id, left: rect.left, top: rect.top, width: rect.width, height: rect.height }
    : { id }
}

function postHover(id: string | null): void {
  const item = id ? lastResolved.find((entry) => entry.commentId === id) : undefined
  const rect = item?.rects[0]
  if (id === hoverId) {
    if (id && rect && overlayFrame()) {
      postToOverlay({ action: 'hover', payload: hoverPayload(id) })
    } else if (!id && overlayFrame()) {
      postToOverlay({ action: 'hover', payload: { id: null } })
    }
    return
  }
  hoverId = id
  paintFocus()
  if (id) {
    void ensureOverlay('boot').then(() => {
      postToOverlay({ action: 'hover', payload: hoverPayload(id) })
    })
    return
  }
  if (overlayFrame()) postToOverlay({ action: 'hover', payload: { id: null } })
}

function inOverlay(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(`#${WEB_NOTES_HOST_ID}`))
}

function activateListeners(): void {
  if (listening) return
  listening = true
  removeForeignWebNotesHost()
  debug('Initialization started', location.href)
  let selectionTimer: ReturnType<typeof setTimeout> | null = null
  const scheduleSelectionCheck = (delay = 10) => {
    if (selectionTimer != null) clearTimeout(selectionTimer)
    selectionTimer = setTimeout(() => {
      selectionTimer = null
      onSelection()
    }, delay)
  }
  cleanups.push(() => {
    if (selectionTimer != null) clearTimeout(selectionTimer)
  })

  listen(window, 'message', onOverlayMessage as EventListener)
  listen(
    document,
    'mousedown',
    (event) => {
      const mouse = event as MouseEvent
      pointerDown = { x: mouse.clientX, y: mouse.clientY }
      if (inOverlay(mouse.target)) return
      pointerSelecting = mouse.button === 0
      if (composerOpen) resetSelectionLifecycle()
      else hideToolbar()
    },
    true,
  )
  listen(
    document,
    'mouseup',
    (event) => {
      const mouse = event as MouseEvent
      const wasSelecting = pointerSelecting
      pointerSelecting = false
      lastPointer = { x: mouse.clientX, y: mouse.clientY }
      if (wasSelecting || !inOverlay(mouse.target)) scheduleSelectionCheck(10)
    },
    true,
  )
  listen(document, 'selectionchange', () => {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) {
      if (selectionTimer != null) clearTimeout(selectionTimer)
      selectionTimer = null
      hideToolbar()
      return
    }
    if (pointerSelecting) return
    scheduleSelectionCheck(80)
  })
  listen(
    document,
    'contextmenu',
    (event) => {
      const mouse = event as MouseEvent
      lastPointer = { x: mouse.clientX, y: mouse.clientY }
    },
    true,
  )
  listen(document, 'keyup', (event) => {
    const key = event as KeyboardEvent
    if (key.key === 'Escape') {
      if (composerOpen) resetSelectionLifecycle()
      return
    }
    if (SELECTION_KEYS.has(key.key)) scheduleSelectionCheck(0)
  })
  listen(
    document,
    'scroll',
    () => {
      rectsDirty = true
      if (scrollFrame != null) return
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = null
        postTrackedAnchor()
        if (commentsOnPage() && overlayFrame()) {
          postToOverlay({ action: 'markers', payload: { markers: markerPayload() } })
        }
        if (state?.settings.inPageCommentsVisible && state.settings.hoverPreviews && lastResolved.length > 0) {
          refreshResolvedRects(lastResolved)
          rectsDirty = false
          postHover(hitResolvedComment(lastResolved, lastPointer.x, lastPointer.y))
        } else if (hoverId) {
          postHover(null)
        }
      })
    },
    { capture: true, passive: true },
  )
  listen(
    document,
    'wheel',
    () => {
      if (hoverId) postHover(null)
    },
    { capture: true, passive: true },
  )
  listen(window, 'resize', () => {
    if (state) applyVisuals()
    postTrackedAnchor()
  })
  listen(
    document,
    'mousemove',
    (event) => {
      const mouse = event as MouseEvent
      if (mouse.buttons !== 0) return
      if (pointerSelecting) {
        pointerSelecting = false
        scheduleSelectionCheck(10)
      }
      if (!state?.settings.inPageCommentsVisible || !state.settings.hoverPreviews) {
        if (hoverId) postHover(null)
        return
      }
      if (lastResolved.length === 0) {
        if (hoverId) postHover(null)
        return
      }
      if (rectsDirty) {
        refreshResolvedRects(lastResolved)
        rectsDirty = false
      }
      postHover(hitResolvedComment(lastResolved, mouse.clientX, mouse.clientY))
    },
    { passive: true },
  )
  listen(
    document,
    'click',
    (event) => {
      const mouse = event as MouseEvent
      const target = mouse.target as Element | null
      if (target?.closest(`#${WEB_NOTES_HOST_ID}, a, button, input, textarea, [contenteditable="true"]`)) return
      if (pointerMoved(mouse)) return
      const selection = window.getSelection()
      if (selection && !selection.isCollapsed) return
      if (!activeId) return
      if (hitResolvedComment(lastResolved, mouse.clientX, mouse.clientY) === activeId) return
      clearActive()
    },
    true,
  )
  watchRoutes()
}

function currentPageIds(): string[] {
  const ids: string[] = []
  if (state?.page?.id) ids.push(state.page.id)
  if (state?.page?.hostname) ids.push(`d:${state.page.hostname}`)
  return ids
}

function ensureWatcher(): void {
  if (watcherStop) return
  watcherStop = watchWebNotes((change) => {
    if (orphaned()) {
      shutdownOrphan()
      return
    }
    if (change.settings) {
      if (!state) {
        void bootWebNotes('boot')
        return
      }
      state.settings = change.settings
      if (!isPageEligible(state)) {
        deactivate()
        return
      }
      if (!listening) {
        void bootWebNotes('boot')
        return
      }
      if (wantsOverlay()) void ensureOverlay('boot').then(applyVisuals)
      else applyVisuals()
    }
    if (change.pageId && listening) {
      const ids = currentPageIds()
      if (ids.length === 0 || ids.includes(change.pageId)) void loadState().then(applyVisuals)
    }
  })
}

/** Idempotent: safe to call from the boot script, background boot messages, and every command. */
export async function bootWebNotes(intent: WebNoteIntent = 'boot'): Promise<void> {
  if (orphaned()) return
  const pointer = getWebNotesContextPointer(window)
  if (pointer) lastPointer = pointer
  ensureWatcher()
  const next = await loadState()
  if (!isPageEligible(next)) {
    deactivate()
    return
  }
  activateListeners()
  if (intent !== 'boot' || wantsOverlay()) {
    await ensureOverlay(intent)
  }
  applyVisuals()
}

export const initializeWebNotes = bootWebNotes

function onOverlayMessage(event: MessageEvent): void {
  const data = event.data as { source?: string; action?: string; payload?: Record<string, unknown> } | null
  if (!data || data.source !== WEB_NOTES_MESSAGE_SOURCE) return
  const origin = extensionOrigin()
  if (origin && event.origin !== origin) return
  if (orphaned()) {
    shutdownOrphan()
    return
  }
  const action = data.action
  const payload = data.payload ?? {}
  if (action === 'ready') {
    flushOverlayQueue()
    return
  }
  if (action === 'blank') {
    composerOpen = false
    window.getSelection()?.removeAllRanges()
    resetSelectionLifecycle()
    return
  }
  if (action === 'pointer') {
    if (hoverId) postHover(null)
    return
  }
  if (action === 'hits') return
  if (action === 'composer') {
    composerOpen = Boolean(payload.open)
    if (composerOpen) debug('Composer opened')
    else releaseOverlayFocus()
    syncObserver()
    return
  }
  if (action === 'navigate') {
    activeId = typeof payload.id === 'string' ? payload.id : null
    if (activeId) hoverId = null
    applyVisuals()
    const comment = activeId ? liveComments().find((item) => item.id === activeId) : undefined
    if (comment && !commentBelongsToFrame(comment, location.href, true)) {
      syncChildFrames(activeId)
      return
    }
    if (comment && state && state.settings.highlightActive !== false) {
      debug('Anchor restored', comment.id)
      const showNative = () => applyNativeCommentSelection(comment.id)
      if (state.settings.autoScroll) scrollRangeIntoView(comment)
      showNative()
      window.requestAnimationFrame(showNative)
      window.setTimeout(showNative, 0)
    } else {
      clearProgrammaticCommentSelection()
    }
    return
  }
  if (action === 'save' && state) {
    const basePage = state.page ?? createPageRecord(location.href, document.title, state.settings.urlMatchingMode)
    if (!basePage) return
    basePage.fingerprint = fingerprintPage(document.title, document.body?.innerText ?? '')
    state.page = basePage
    const type = payload.type === 'location' || payload.type === 'general' ? payload.type : 'text'
    const comment = createComment({
      pageId: type === 'general' ? `d:${basePage.hostname}` : basePage.id,
      type,
      content: String(payload.content ?? ''),
      selectedText: typeof payload.selectedText === 'string' && payload.selectedText ? payload.selectedText : undefined,
      anchor:
        payload.anchor && typeof payload.anchor === 'object'
          ? {
              ...(payload.anchor as object),
              type: type === 'location' ? ('location' as const) : ('text' as const),
              pageFingerprint: basePage.fingerprint,
            }
          : undefined,
      tags: Array.isArray(payload.tags) ? payload.tags.map(String) : [],
      color: typeof payload.color === 'string' ? payload.color : state.settings.highlightColor,
      author: authorFromSettings(state.settings),
    })
    const page =
      type === 'general'
        ? { ...basePage, id: `d:${basePage.hostname}`, scope: 'domain' as const, normalizedUrl: basePage.origin }
        : basePage
    activeId = null
    hoverId = null
    const enableInPage = (type === 'text' || type === 'location') && !state.settings.inPageCommentsVisible
    state.comments = [...state.comments, comment]
    window.getSelection()?.removeAllRanges()
    resetSelectionLifecycle()
    releaseOverlayFocus()
    void (async () => {
      const result = await sendMessage<{ error?: string }>({ type: 'WEB_NOTES_SAVE_COMMENT', page, comment })
      if (result?.error === 'quota') {
        state!.comments = state!.comments.filter((item) => item.id !== comment.id)
        postToOverlay({ action: 'toast', payload: { text: 'quota' } })
        applyVisuals()
        return
      }
      if (enableInPage) {
        await sendMessage({ type: 'WEB_NOTES_PATCH_SETTINGS', patch: { inPageCommentsVisible: true } })
      }
      await loadState()
      applyVisuals()
      postToOverlay({ action: 'saved', payload: { id: comment.id } })
      debug('Comment saved', comment.id)
      debug('New selection ready')
    })()
    return
  }
  if (action === 'mutate' && typeof payload.commentId === 'string' && state) {
    const pageId = String(payload.pageId ?? state.page?.id ?? '')
    const viewportX = typeof payload.viewportX === 'number' ? payload.viewportX : null
    const viewportY = typeof payload.viewportY === 'number' ? payload.viewportY : null
    const moved =
      viewportX != null && viewportY != null
        ? { type: 'location' as const, documentX: viewportX + window.scrollX, documentY: viewportY + window.scrollY }
        : undefined
    void sendMessage({
      type: 'WEB_NOTES_MUTATE_COMMENT',
      pageId,
      commentId: payload.commentId,
      action: payload.op as never,
      content: typeof payload.content === 'string' ? payload.content : undefined,
      tags: Array.isArray(payload.tags) ? payload.tags.map(String) : undefined,
      color: typeof payload.color === 'string' ? payload.color : undefined,
      checklist: Array.isArray(payload.checklist) ? (payload.checklist as never) : undefined,
      anchor: (payload.anchor as never) ?? moved,
    }).then(() => loadState().then(applyVisuals))
    return
  }
  if (action === 'settings') {
    void sendMessage({ type: 'WEB_NOTES_PATCH_SETTINGS', patch: payload }).then(() =>
      loadState().then((next) => {
        if (!isPageEligible(next)) deactivate()
        else {
          if (wantsOverlay()) void ensureOverlay('boot')
          applyVisuals()
        }
      }),
    )
    return
  }
  if (action === 'reattach' && typeof payload.commentId === 'string') {
    const captured = captureSelection()
    if (!captured || !state) return
    void sendMessage({
      type: 'WEB_NOTES_MUTATE_COMMENT',
      pageId: state.page?.id ?? '',
      commentId: payload.commentId,
      action: 'reattach',
      anchor: captured.anchor,
    }).then(() => loadState().then(applyVisuals))
  }
}

function postIntent(intent: WebNoteIntent, extra?: Record<string, unknown>): void {
  postToOverlay({
    action: 'intent',
    payload: overlaySnapshot({ intent, ...extra }),
  })
}

export async function handleFrameSelectionOnTop(payload: {
  intent: WebNoteFrameSelectionIntent
  text?: string
  rect?: { left: number; top: number; width: number; height: number }
  anchor?: WebNoteAnchor
  frameUrl?: string
}): Promise<void> {
  if (payload.intent === 'clear') {
    hideToolbar()
    return
  }
  trackedAnchor = null
  await bootWebNotes(payload.intent === 'toolbar' ? 'boot' : payload.intent)
  if (!state || !isPageEligible(state)) {
    hideToolbar()
    return
  }
  const frameUrl = payload.frameUrl || payload.anchor?.frameUrl || ''
  const sourceRect = payload.rect ?? { left: 0, top: 0, width: 0, height: 0 }
  const iframe = frameUrl ? findEmbeddingIframe(frameUrl, lastPointer) : null
  const mapped = iframe ? mapFrameRectToTop(iframe, sourceRect) : null
  const text = payload.text ?? ''
  const anchor = payload.anchor ?? { type: 'text' as const, exactText: text }
  if (payload.intent === 'toolbar') {
    if (!mapped || !selectionToolbarAllowed(state.settings)) {
      hideToolbar()
      return
    }
    await ensureOverlay('boot')
    postToOverlay({
      action: 'toolbar',
      payload: { text, rect: mapped, anchor },
    })
    return
  }
  await ensureOverlay(payload.intent)
  composerOpen = true
  const rect = mapped ?? {
    left: Math.max(16, window.innerWidth - 320),
    top: 24,
    width: sourceRect.width,
    height: sourceRect.height,
  }
  postToOverlay({
    action: 'compose',
    payload: {
      type: payload.intent === 'add-note' ? 'location' : text ? 'text' : 'general',
      text,
      rect,
      anchor,
    },
  })
  if (!mapped) postIntent('open')
  postToOverlay({ action: 'state', payload: overlaySnapshot() })
}

export async function handleFrameHoverOnTop(payload: {
  id: string | null
  rect?: { left: number; top: number; width: number; height: number }
  frameUrl?: string
}): Promise<void> {
  if (!payload.id) {
    if (hoverId) postHover(null)
    return
  }
  if (!state?.settings.inPageCommentsVisible || !state.settings.hoverPreviews) {
    if (hoverId) postHover(null)
    return
  }
  const source = payload.rect
  const iframe = payload.frameUrl ? findEmbeddingIframe(payload.frameUrl, lastPointer) : null
  const mapped = source && iframe ? mapFrameRectToTop(iframe, source) : source
  hoverId = payload.id
  await ensureOverlay('boot')
  postToOverlay({
    action: 'hover',
    payload: mapped
      ? { id: payload.id, left: mapped.left, top: mapped.top, width: mapped.width, height: mapped.height }
      : { id: payload.id },
  })
}

export async function handleWebNotesCommand(
  intent: WebNoteIntent,
  click?: { x: number; y: number },
  selectionText?: string,
): Promise<void> {
  await bootWebNotes(intent === 'toggle' ? 'boot' : intent)
  if (!state || !isPageEligible(state)) return

  if (intent === 'toggle') {
    const inPageCommentsVisible = !state.settings.inPageCommentsVisible
    activeId = null
    hoverId = null
    resetSelectionLifecycle()
    await sendMessage({ type: 'WEB_NOTES_PATCH_SETTINGS', patch: { inPageCommentsVisible } })
    await loadState()
    if (inPageCommentsVisible || wantsOverlay()) await ensureOverlay('toggle')
    else if (isOwnedWebNotesHost(overlayHost()) && !state.settings.selectionToolbarEnabled) {
      removeOwnedWebNotesHost()
      overlayReady = false
    }
    applyVisuals()
    postIntent('toggle', { inPageCommentsVisible })
    return
  }

  if (intent === 'close') {
    if (overlayFrame()) postIntent('close')
    if (!state.settings.floatingSidebarEnabled && isOwnedWebNotesHost(overlayHost())) {
      removeOwnedWebNotesHost()
      overlayReady = false
    }
    return
  }

  await ensureOverlay(intent)
  if (intent === 'add-comment') {
    const point = click ?? lastPointer
    const captured = captureSelection() ?? (selectionText ? captureSelectionFromText(selectionText, point) : null)
    postToOverlay({ action: 'toolbar', payload: null })
    trackedAnchor = captured
      ? trackForRect(captured.rect, captured.range)
      : trackForRect({ left: point.x, top: point.y })
    postToOverlay({
      action: 'compose',
      payload: captured
        ? { type: 'text', text: captured.text, rect: captured.rect, anchor: captured.anchor }
        : {
            type: 'general',
            text: '',
            rect: { left: point.x, top: point.y, width: 0, height: 0 },
          },
    })
    composerOpen = true
    postToOverlay({ action: 'state', payload: overlaySnapshot() })
    return
  }
  if (intent === 'add-note') {
    const point = click ?? lastPointer
    const noteRect = { left: point.x + 8, top: point.y + 8, width: 0, height: 0 }
    postToOverlay({ action: 'toolbar', payload: null })
    trackedAnchor = trackForRect(noteRect)
    postToOverlay({
      action: 'compose',
      payload: {
        type: 'location',
        text: '',
        rect: noteRect,
        anchor: captureLocation(point),
      },
    })
    composerOpen = true
    postToOverlay({ action: 'state', payload: overlaySnapshot() })
    return
  }
  await loadState()
  applyVisuals()
  postIntent(intent)
}

export function unmountWebNotes(): void {
  deactivate()
}
