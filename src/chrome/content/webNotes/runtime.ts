import { sendMessage } from '@/core/messaging'
import {
  DEFAULT_WEB_NOTES_SETTINGS,
  WEB_NOTES_HOST_ID,
  WEB_NOTES_HOST_SOURCE,
  WEB_NOTES_MESSAGE_SOURCE,
  createComment,
  fingerprintPage,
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
import { captureLocation, captureSelection } from './selection'

interface PageState {
  settings: WebNoteSettings
  page: WebNotePage | null
  comments: WebNoteComment[]
  unsupported: boolean
}

let started = false
let lastUrl = location.href
let poll: number | null = null
let observer: MutationObserver | null = null
let mutationTimer: number | null = null
let state: PageState | null = null
let activeId: string | null = null
let composerOpen = false
let lastResolved: ResolvedAnchor[] = []
let lastPointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
let pointerDown = { x: 0, y: 0 }
let hoverId: string | null = null
let overlayReady = false
const pendingToOverlay: Record<string, unknown>[] = []
const cleanups: Array<() => void> = []

function overlayFrame(): HTMLIFrameElement | null {
  return document.getElementById(WEB_NOTES_HOST_ID)?.shadowRoot?.querySelector('iframe') ?? null
}

function bindOverlayFrame(): void {
  const frame = overlayFrame()
  if (!frame || frame.dataset.tbxBound === '1') return
  frame.dataset.tbxBound = '1'
  frame.addEventListener('load', () => {
    overlayReady = false
  })
}

function deliverToOverlay(payload: Record<string, unknown>): void {
  overlayFrame()?.contentWindow?.postMessage({ source: WEB_NOTES_HOST_SOURCE, ...payload }, '*')
}

function postToOverlay(payload: Record<string, unknown>): void {
  bindOverlayFrame()
  if (!overlayReady || !overlayFrame()?.contentWindow) {
    pendingToOverlay.push(payload)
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

async function loadState(): Promise<PageState> {
  const loaded = await sendMessage<PageState>({
    type: 'WEB_NOTES_GET_STATE',
    url: location.href,
    title: document.title,
  })
  state = {
    settings: loaded?.settings ?? DEFAULT_WEB_NOTES_SETTINGS,
    page: loaded?.page ?? null,
    comments: loaded?.comments ?? [],
    unsupported: loaded?.unsupported ?? true,
  }
  if (state.page) state.page.fingerprint = fingerprintPage(document.title, document.body?.innerText ?? '')
  return state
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
  if (!isFeatureActive(state.settings) || state.unsupported) {
    clearHighlights()
    lastResolved = []
    postToOverlay({ action: 'state', payload: overlaySnapshot() })
    return
  }
  if (commentsOnPage()) {
    const map = getDocumentTextMap()
    lastResolved = paintHighlights(liveComments(), state.settings, activeId, map)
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
      postToOverlay({ action: 'hover', payload: { id: null } })
    }
  }
  postToOverlay({ action: 'state', payload: overlaySnapshot() })
  syncObserver()
}

async function ensureOverlay(intent: WebNoteIntent = 'boot'): Promise<void> {
  if (!overlayFrame()) {
    overlayReady = false
    await sendMessage({ type: 'WEB_NOTES_ENSURE_OVERLAY', intent })
  }
  bindOverlayFrame()
}

function dismissSelectionUi(): void {
  composerOpen = false
  window.getSelection()?.removeAllRanges()
  postToOverlay({ action: 'cancel' })
  postToOverlay({ action: 'toolbar', payload: null })
}

function selectionContainsPoint(x: number, y: number): boolean {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return false
  const rect = selection.getRangeAt(0).getBoundingClientRect()
  return x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height
}

function onSelection(): void {
  if (!state?.settings.selectionToolbarEnabled || !state.settings.textCommentsEnabled) return
  if (composerOpen) return
  const captured = captureSelection()
  if (!captured) {
    postToOverlay({ action: 'toolbar', payload: null })
    return
  }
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
  const needed = composerOpen || liveComments().length > 0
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
    postToOverlay({ action: 'route', payload: { url: location.href, title: document.title } })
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

function postHover(id: string | null): void {
  if (id === hoverId) return
  hoverId = id
  const item = id ? lastResolved.find((entry) => entry.commentId === id) : undefined
  const rect = item?.rects[0]
  postToOverlay({
    action: 'hover',
    payload: rect
      ? { id, left: rect.left, top: rect.top, width: rect.width, height: rect.height }
      : { id },
  })
}

export async function bootWebNotes(intent: WebNoteIntent = 'boot'): Promise<void> {
  const next = await loadState()
  if (next.unsupported || !next.settings || !isFeatureActive(next.settings)) {
    teardown()
    return
  }
  if (!started) {
    started = true
    listen(document, 'mouseup', () => window.setTimeout(onSelection, 0), true)
    listen(
      document,
      'mousedown',
      (event) => {
        const mouse = event as MouseEvent
        pointerDown = { x: mouse.clientX, y: mouse.clientY }
        const target = mouse.target as Element | null
        if (mouse.button !== 0) return
        if (target?.closest(`#${WEB_NOTES_HOST_ID}, input, textarea, [contenteditable="true"]`)) return
        if (window.getSelection() && !window.getSelection()?.isCollapsed && !selectionContainsPoint(mouse.clientX, mouse.clientY)) {
          window.getSelection()?.removeAllRanges()
          postToOverlay({ action: 'toolbar', payload: null })
        }
      },
      true,
    )
    listen(document, 'selectionchange', () => {
      if (composerOpen) return
      const selection = window.getSelection()
      if (!selection || selection.isCollapsed) postToOverlay({ action: 'toolbar', payload: null })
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
        postToOverlay({ action: 'cancel' })
      }
    })
    listen(
      window,
      'scroll',
      () => {
        if (commentsOnPage()) postToOverlay({ action: 'markers', payload: { markers: markerPayload() } })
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
        if (!commentsOnPage()) return
        const id = hitResolvedComment(lastResolved, mouse.clientX, mouse.clientY)
        if (!id) return
        activeId = id
        void ensureOverlay('view').then(() => {
          postToOverlay({ action: 'select', payload: { id } })
          applyVisuals()
        })
      },
      true,
    )
    watchSpa()
    listen(window, 'message', onOverlayMessage as EventListener)
    cleanups.push(
      watchWebNotes((change) => {
        if (change.settings) {
          if (!state) return
          state.settings = change.settings
          if (!isFeatureActive(change.settings)) {
            teardown()
            return
          }
          if (change.settings.inPageCommentsVisible) void ensureOverlay('boot')
          applyVisuals()
        }
        if (change.pageId) void loadState().then(applyVisuals)
      }),
    )
  }
  applyVisuals()
  if (intent !== 'boot' || next.settings.inPageCommentsVisible) {
    await ensureOverlay(intent)
  }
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
  if (action === 'navigate' && typeof payload.id === 'string') {
    activeId = payload.id
    const comment = liveComments().find((item) => item.id === payload.id)
    if (comment && state?.settings.autoScroll) scrollRangeIntoView(comment)
    applyVisuals()
    return
  }
  if (action === 'save' && state?.page) {
    const type = payload.type === 'location' || payload.type === 'general' ? payload.type : 'text'
    const comment = createComment({
      pageId: type === 'general' ? `d:${state.page.hostname}` : state.page.id,
      type,
      content: String(payload.content ?? ''),
      selectedText: typeof payload.selectedText === 'string' ? payload.selectedText : undefined,
      anchor:
        payload.anchor && typeof payload.anchor === 'object'
          ? {
              ...(payload.anchor as object),
              type: type === 'location' ? ('location' as const) : ('text' as const),
              pageFingerprint: state.page.fingerprint,
            }
          : undefined,
      tags: Array.isArray(payload.tags) ? payload.tags.map(String) : [],
      color: typeof payload.color === 'string' ? payload.color : state.settings.highlightColor,
      author: authorFromSettings(state.settings),
    })
    const page =
      type === 'general'
        ? { ...state.page, id: `d:${state.page.hostname}`, scope: 'domain' as const, normalizedUrl: state.page.origin }
        : state.page
    void sendMessage<{ error?: string }>({ type: 'WEB_NOTES_SAVE_COMMENT', page, comment }).then((result) => {
      if (result?.error === 'quota') postToOverlay({ action: 'toast', payload: { text: 'quota' } })
      return loadState().then(applyVisuals)
    })
    composerOpen = false
    window.getSelection()?.removeAllRanges()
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
        if (!isFeatureActive(next.settings)) teardown()
        else {
          if (next.settings.inPageCommentsVisible) void ensureOverlay('boot')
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

export async function handleWebNotesCommand(intent: WebNoteIntent, click?: { x: number; y: number }): Promise<void> {
  await bootWebNotes(intent === 'toggle' ? 'boot' : intent)
  if (!state || state.unsupported || !isFeatureActive(state.settings)) return

  if (intent === 'toggle') {
    const inPageCommentsVisible = !state.settings.inPageCommentsVisible
    await sendMessage({ type: 'WEB_NOTES_PATCH_SETTINGS', patch: { inPageCommentsVisible } })
    await loadState()
    if (inPageCommentsVisible) await ensureOverlay('toggle')
    applyVisuals()
    postIntent('toggle', { inPageCommentsVisible })
    return
  }

  await ensureOverlay(intent)
  if (intent === 'add-comment') {
    const captured = captureSelection()
    postToOverlay({
      action: 'compose',
      payload: captured
        ? { type: 'text', text: captured.text, rect: captured.rect, anchor: captured.anchor }
        : { type: 'general', text: '', rect: { left: window.innerWidth / 2 - 150, top: 120, width: 0, height: 0 } },
    })
    composerOpen = true
    postIntent(intent)
    return
  }
  if (intent === 'add-note') {
    const point = click ?? lastPointer
    postToOverlay({
      action: 'compose',
      payload: {
        type: 'location',
        text: '',
        rect: { left: point.x + 12, top: point.y + 12, width: 0, height: 0 },
        anchor: captureLocation(point),
      },
    })
    composerOpen = true
    postIntent(intent)
    return
  }
  postIntent(intent)
}

export function unmountWebNotes(): void {
  teardown()
}
