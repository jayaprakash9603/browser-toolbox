import { sendMessage } from '@/core/messaging'
import {
  DEFAULT_WEB_NOTES_SETTINGS,
  WEB_NOTES_HOST_ID,
  WEB_NOTES_HOST_SOURCE,
  WEB_NOTES_MESSAGE_SOURCE,
  createComment,
  createPageRecord,
  fingerprintPage,
  isExcludedHost,
  watchWebNotes,
} from '@/core/webNotes'
import { authorFromSettings, isFeatureActive } from '@/core/webNotes/settings'
import type { ResolvedAnchor, WebNoteComment, WebNoteIntent, WebNotePage, WebNoteSettings } from '@/core/webNotes/types'

import {
  clearHighlights,
  getDocumentTextMap,
  hitResolvedComment,
  invalidateDocumentTextMap,
  paintHighlights,
  scrollRangeIntoView,
} from './highlights'
import { mountWebNotesHost } from './hostMount'
import { captureLocation, captureSelection, captureSelectionFromText } from './selection'

interface PageState {
  settings: WebNoteSettings
  page: WebNotePage | null
  comments: WebNoteComment[]
  unsupported: boolean
  incognito?: boolean
}

const SELECTION_KEYS = new Set(['Shift', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'a', 'A'])

let started = false
let lastUrl = location.href
let poll: number | null = null
let observer: MutationObserver | null = null
let mutationTimer: number | null = null
let state: PageState | null = null
let loadingState: Promise<PageState> | null = null
let activeId: string | null = null
let composerOpen = false
let lastResolved: ResolvedAnchor[] = []
let lastPointer = { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 3) }
let pointerDown = { x: 0, y: 0 }
let hoverId: string | null = null
let overlayReady = false
const pendingToOverlay: Record<string, unknown>[] = []
const cleanups: Array<() => void> = []

export function recordWebNotesContextPointer(x: number, y: number): void {
  lastPointer = { x, y }
}

function overlayFrame(): HTMLIFrameElement | null {
  return document.getElementById(WEB_NOTES_HOST_ID)?.shadowRoot?.querySelector('iframe') ?? null
}

function deliverToOverlay(payload: Record<string, unknown>): void {
  overlayFrame()?.contentWindow?.postMessage({ source: WEB_NOTES_HOST_SOURCE, ...payload }, '*')
}

function postToOverlay(payload: Record<string, unknown>): void {
  const frame = overlayFrame()
  if (!frame?.contentWindow) {
    if (payload.action === 'state') {
      const idx = pendingToOverlay.findIndex((item) => item.action === 'state')
      if (idx >= 0) pendingToOverlay.splice(idx, 1)
    }
    pendingToOverlay.push(payload)
    return
  }
  if (!overlayReady) {
    if (payload.action === 'state') {
      const idx = pendingToOverlay.findIndex((item) => item.action === 'state')
      if (idx >= 0) pendingToOverlay.splice(idx, 1)
    }
    pendingToOverlay.push(payload)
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

async function loadState(): Promise<PageState> {
  if (loadingState) return loadingState
  loadingState = (async () => {
    const loaded = await sendMessage<PageState>({
      type: 'WEB_NOTES_GET_STATE',
      url: location.href,
      title: document.title,
    })
    const settings = loaded?.settings ?? DEFAULT_WEB_NOTES_SETTINGS
    const page = loaded?.page ?? createPageRecord(location.href, document.title, settings.urlMatchingMode)
    state = {
      settings,
      page,
      comments: loaded?.comments ?? [],
      unsupported: loaded ? loaded.unsupported : !/^(https?|file):/i.test(location.href),
      incognito: loaded?.incognito,
    }
    if (state.page) state.page.fingerprint = fingerprintPage(document.title, document.body?.innerText ?? '')
    return state
  })().finally(() => {
    loadingState = null
  })
  return loadingState
}

function liveComments(): WebNoteComment[] {
  return (state?.comments ?? []).filter((item) => !item.isDeleted)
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
    clearHighlights()
    lastResolved = []
    if (overlayFrame()) postToOverlay({ action: 'state', payload: overlaySnapshot() })
    return
  }
  if (commentsOnPage()) {
    const map = getDocumentTextMap()
    lastResolved = paintHighlights(liveComments(), state.settings, activeId, map, hoverId)
    const needs = lastResolved.filter((item) => item.needsReattach).map((item) => item.commentId)
    if (needs.length > 0) {
      state.comments = state.comments.map((comment) =>
        needs.includes(comment.id) ? { ...comment, needsReattach: true } : comment,
      )
    }
  } else {
    clearHighlights()
    lastResolved = []
    if (hoverId) {
      hoverId = null
      if (overlayFrame()) postToOverlay({ action: 'hover', payload: { id: null } })
    }
  }
  if (overlayFrame() || pendingToOverlay.length > 0) {
    postToOverlay({ action: 'state', payload: overlaySnapshot() })
  }
  syncObserver()
}

async function ensureOverlay(intent: WebNoteIntent = 'boot'): Promise<void> {
  if (!overlayFrame()) {
    overlayReady = false
    try {
      mountWebNotesHost(chrome.runtime.getURL('web-notes.html'), lastPointer)
    } catch {
      /* fallback to background script injection if needed */
    }
  }
  if (!overlayFrame()) {
    await sendMessage({ type: 'WEB_NOTES_ENSURE_OVERLAY', intent })
  }
}

function dismissSelectionUi(): void {
  composerOpen = false
  window.getSelection()?.removeAllRanges()
  if (overlayFrame()) {
    postToOverlay({ action: 'cancel' })
    postToOverlay({ action: 'toolbar', payload: null })
  }
}

function onSelection(): void {
  if (!state) {
    void bootWebNotes('boot').then(() => {
      if (state) onSelection()
    })
    return
  }
  if (!isPageEligible(state)) return
  if (!state.settings.selectionToolbarEnabled || !state.settings.textCommentsEnabled) return
  const captured = captureSelection()
  if (!captured) {
    if (overlayFrame()) postToOverlay({ action: 'toolbar', payload: null })
    return
  }
  composerOpen = false
  void ensureOverlay('boot').then(() => {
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

function syncObserver(): void {
  const needed = composerOpen || (commentsOnPage() && liveComments().length > 0)
  if (!needed) {
    observer?.disconnect()
    observer = null
    return
  }
  if (observer) return
  observer = new MutationObserver((mutations) => {
    if (
      mutations.every((mutation) => {
        const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement
        return Boolean(target?.closest(`#${WEB_NOTES_HOST_ID}`))
      })
    ) {
      return
    }
    if (mutationTimer != null) return
    mutationTimer = window.setTimeout(() => {
      mutationTimer = null
      invalidateDocumentTextMap()
      applyVisuals()
    }, 180)
  })
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true })
}

function watchSpa(): void {
  const onRoute = () => {
    if (location.href === lastUrl) return
    lastUrl = location.href
    invalidateDocumentTextMap()
    void loadState().then(() => applyVisuals())
    if (overlayFrame()) postToOverlay({ action: 'route', payload: { url: location.href, title: document.title } })
  }
  listen(window, 'popstate', onRoute)
  listen(window, 'hashchange', onRoute)
  poll = window.setInterval(onRoute, 1000)
}

function teardown(): void {
  for (const stop of cleanups) stop()
  cleanups.length = 0
  if (poll != null) window.clearInterval(poll)
  poll = null
  if (mutationTimer != null) window.clearTimeout(mutationTimer)
  mutationTimer = null
  observer?.disconnect()
  observer = null
  started = false
  composerOpen = false
  overlayReady = false
  pendingToOverlay.length = 0
  lastResolved = []
  hoverId = null
  document.getElementById(WEB_NOTES_HOST_ID)?.remove()
  clearHighlights()
  invalidateDocumentTextMap()
}

function pointerMoved(mouse: MouseEvent): boolean {
  return Math.hypot(mouse.clientX - pointerDown.x, mouse.clientY - pointerDown.y) > 4
}

function paintFocusHighlights(): void {
  if (!state || !commentsOnPage()) {
    clearHighlights()
    return
  }
  lastResolved = paintHighlights(liveComments(), state.settings, activeId, getDocumentTextMap(), hoverId)
}

function postHover(id: string | null): void {
  if (id === hoverId) return
  hoverId = id
  paintFocusHighlights()
  const item = id ? lastResolved.find((entry) => entry.commentId === id) : undefined
  const rect = item?.rects[0]
  if (id) {
    void ensureOverlay('boot').then(() => {
      postToOverlay({
        action: 'hover',
        payload: rect
          ? { id, left: rect.left, top: rect.top, width: rect.width, height: rect.height }
          : { id },
      })
    })
    return
  }
  if (overlayFrame()) postToOverlay({ action: 'hover', payload: { id: null } })
}

function ensureListeners(): void {
  if (started) return
  started = true
  let selectionTimer: ReturnType<typeof setTimeout> | null = null
  const scheduleSelectionCheck = (delay = 10) => {
    if (selectionTimer != null) clearTimeout(selectionTimer)
    selectionTimer = setTimeout(() => {
      selectionTimer = null
      onSelection()
    }, delay)
  }

  listen(window, 'message', onOverlayMessage as EventListener)
  listen(
    document,
    'mouseup',
    (event) => {
      const mouse = event as MouseEvent
      lastPointer = { x: mouse.clientX, y: mouse.clientY }
      scheduleSelectionCheck(10)
    },
    true,
  )
  listen(
    document,
    'mousedown',
    (event) => {
      const mouse = event as MouseEvent
      pointerDown = { x: mouse.clientX, y: mouse.clientY }
      const target = mouse.target as Element | null
      if (target?.closest(`#${WEB_NOTES_HOST_ID}`)) return
      if (composerOpen) {
        composerOpen = false
        if (overlayFrame()) postToOverlay({ action: 'cancel' })
      }
    },
    true,
  )
  listen(document, 'selectionchange', () => {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) {
      if (overlayFrame()) postToOverlay({ action: 'toolbar', payload: null })
      return
    }
    scheduleSelectionCheck(60)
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
      composerOpen = false
      if (overlayFrame()) postToOverlay({ action: 'cancel' })
      return
    }
    if (SELECTION_KEYS.has(key.key)) {
      window.setTimeout(onSelection, 0)
    }
  })
  listen(
    window,
    'scroll',
    () => {
      if (commentsOnPage() && overlayFrame()) {
        postToOverlay({ action: 'markers', payload: { markers: markerPayload() } })
      }
    },
    { passive: true },
  )
  listen(window, 'resize', () => {
    if (state) applyVisuals()
  })
  listen(
    document,
    'mousemove',
    (event) => {
      if (!state?.settings.inPageCommentsVisible || !state.settings.hoverPreviews) {
        if (hoverId) postHover(null)
        return
      }
      const mouse = event as MouseEvent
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
      if (commentsOnPage() && hitResolvedComment(lastResolved, mouse.clientX, mouse.clientY)) return
      activeId = null
      paintFocusHighlights()
      if (overlayFrame()) postToOverlay({ action: 'select', payload: { id: null } })
    },
    true,
  )
  watchSpa()
  cleanups.push(
    watchWebNotes((change) => {
      if (change.settings) {
        if (!state) return
        state.settings = change.settings
        if (!isPageEligible(state)) {
          teardown()
          return
        }
        if (change.settings.inPageCommentsVisible && liveComments().length > 0) {
          void ensureOverlay('boot').then(applyVisuals)
          return
        }
        applyVisuals()
      }
      if (change.pageId) void loadState().then(applyVisuals)
    }),
  )
}

export async function bootWebNotes(intent: WebNoteIntent = 'boot'): Promise<void> {
  ensureListeners()
  const next = await loadState()
  if (!isPageEligible(next)) {
    teardown()
    return
  }
  if (intent !== 'boot' || (next.settings.inPageCommentsVisible && liveComments().length > 0)) {
    await ensureOverlay(intent)
  }
  applyVisuals()
}

function onOverlayMessage(event: MessageEvent): void {
  const data = event.data as { source?: string; action?: string; payload?: Record<string, unknown> } | null
  if (!data || data.source !== WEB_NOTES_MESSAGE_SOURCE) return
  const action = data.action
  const payload = data.payload ?? {}
  if (action === 'ready') {
    flushOverlayQueue()
    return
  }
  if (action === 'blank') {
    dismissSelectionUi()
    return
  }
  if (action === 'pointer') return
  if (action === 'hits') return
  if (action === 'composer') {
    composerOpen = Boolean(payload.open)
    syncObserver()
    return
  }
  if (action === 'navigate') {
    activeId = typeof payload.id === 'string' ? payload.id : null
    const comment = activeId ? liveComments().find((item) => item.id === activeId) : undefined
    if (comment && state?.settings.autoScroll) scrollRangeIntoView(comment)
    applyVisuals()
    return
  }
  if (action === 'save' && state) {
    const basePage = state.page ?? createPageRecord(location.href, document.title, state.settings.urlMatchingMode)
    if (!basePage) return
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
    void (async () => {
      const result = await sendMessage<{ error?: string }>({ type: 'WEB_NOTES_SAVE_COMMENT', page, comment })
      if (result?.error === 'quota') {
        postToOverlay({ action: 'toast', payload: { text: 'quota' } })
        return
      }
      if (enableInPage) {
        await sendMessage({ type: 'WEB_NOTES_PATCH_SETTINGS', patch: { inPageCommentsVisible: true } })
      }
      await loadState()
      applyVisuals()
      postToOverlay({ action: 'saved', payload: { id: comment.id } })
    })()
    composerOpen = false
    window.getSelection()?.removeAllRanges()
    postToOverlay({ action: 'cancel' })
    postToOverlay({ action: 'toolbar', payload: null })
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
      anchor: (payload.anchor as never) ?? moved,
    }).then(() => loadState().then(applyVisuals))
    return
  }
  if (action === 'settings') {
    void sendMessage({ type: 'WEB_NOTES_PATCH_SETTINGS', patch: payload }).then(() =>
      loadState().then((next) => {
        if (!isPageEligible(next)) teardown()
        else {
          if (next.settings.inPageCommentsVisible && liveComments().length > 0) void ensureOverlay('boot')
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

export async function handleWebNotesCommand(
  intent: WebNoteIntent,
  click?: { x: number; y: number },
  selectionText?: string,
): Promise<void> {
  await bootWebNotes(intent === 'toggle' ? 'boot' : intent)
  if (!state || !isPageEligible(state)) return

  if (intent === 'toggle') {
    const inPageCommentsVisible = !state.settings.inPageCommentsVisible
    await sendMessage({ type: 'WEB_NOTES_PATCH_SETTINGS', patch: { inPageCommentsVisible } })
    await loadState()
    await ensureOverlay('toggle')
    applyVisuals()
    postIntent('toggle', { inPageCommentsVisible })
    return
  }

  if (intent === 'close') {
    if (overlayFrame()) postIntent('close')
    document.getElementById(WEB_NOTES_HOST_ID)?.remove()
    overlayReady = false
    return
  }

  await ensureOverlay(intent)
  if (intent === 'add-comment') {
    const point = click ?? lastPointer
    const captured = captureSelection() ?? (selectionText ? captureSelectionFromText(selectionText, point) : null)
    postToOverlay({ action: 'toolbar', payload: null })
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
    postToOverlay({ action: 'toolbar', payload: null })
    postToOverlay({
      action: 'compose',
      payload: {
        type: 'location',
        text: '',
        rect: { left: point.x + 8, top: point.y + 8, width: 0, height: 0 },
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
  teardown()
}
