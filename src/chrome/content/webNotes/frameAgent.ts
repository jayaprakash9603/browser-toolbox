import { sendMessage } from '@/core/messaging'
import {
  DEFAULT_WEB_NOTES_SETTINGS,
  WEB_NOTES_FRAME_CHIP_ID,
  commentBelongsToFrame,
  isWebNotesTopFrame,
  selectionToolbarAllowed,
  watchWebNotes,
} from '@/core/webNotes'
import { isFeatureActive } from '@/core/webNotes/settings'
import type { ResolvedAnchor, WebNoteComment, WebNoteIntent, WebNoteSettings } from '@/core/webNotes/types'
import type { WebNoteFrameSelectionIntent } from '@/core/webNotes/frames'

import {
  applyNativeCommentSelection,
  clearHighlights,
  clearProgrammaticCommentSelection,
  getDocumentTextMap,
  hitResolvedComment,
  invalidateDocumentTextMap,
  paintResolved,
  refreshResolvedRects,
  resolveComments,
  scrollRangeIntoView,
} from './highlights'
import { captureLocation, captureSelection, captureSelectionFromText } from './selection'
import { getWebNotesContextPointer } from './ownership'

interface FramePageState {
  settings: WebNoteSettings
  comments: WebNoteComment[]
  incognito?: boolean
}

const TOP_INTENTS = new Set<WebNoteIntent>(['toggle', 'open', 'collapse', 'close', 'view', 'settings', 'boot'])

let booted = false
let watcherStop: (() => void) | null = null
let cleanups: Array<() => void> = []
let listening = false
let state: FramePageState | null = null
let activeId: string | null = null
let pointerSelecting = false
let lastPointer = { x: 24, y: 24 }
let selectionTimer: ReturnType<typeof setTimeout> | null = null
let toolbarVisible = false
let lastResolved: ResolvedAnchor[] = []
let lastHoverId: string | null = null
let hoverFrame: number | null = null

function frameComments(comments: WebNoteComment[]): WebNoteComment[] {
  return comments.filter((item) => !item.isDeleted && commentBelongsToFrame(item, location.href, false))
}

function clearFrameToolbar(): void {
  if (!toolbarVisible) return
  toolbarVisible = false
  void sendMessage({
    type: 'WEB_NOTES_FRAME_SELECTION',
    intent: 'clear',
    frameUrl: location.href,
  })
}

function removeLegacyChip(): void {
  document.getElementById(WEB_NOTES_FRAME_CHIP_ID)?.remove()
}

async function loadFrameState(): Promise<FramePageState> {
  const loaded = await sendMessage<FramePageState & { unsupported?: boolean; incognito?: boolean }>({
    type: 'WEB_NOTES_GET_STATE',
  })
  const settings = loaded?.settings ?? DEFAULT_WEB_NOTES_SETTINGS
  const next: FramePageState = {
    settings,
    comments: loaded?.comments ?? [],
    incognito: loaded?.incognito,
  }
  state = next
  return next
}

function paintFrame(active?: string | null): void {
  if (!state || !isFeatureActive(state.settings, Boolean(state.incognito)) || !state.settings.inPageCommentsVisible) {
    clearFrameToolbar()
    lastResolved = []
    clearHighlights()
    clearProgrammaticCommentSelection()
    return
  }
  const targets = frameComments(state.comments)
  if (targets.length === 0) {
    lastResolved = []
    clearHighlights()
    return
  }
  invalidateDocumentTextMap()
  lastResolved = resolveComments(targets, state.settings, getDocumentTextMap())
  paintResolved(lastResolved, state.settings, null, null)
  const focus = active ?? activeId
  if (focus && state.settings.highlightActive !== false && targets.some((item) => item.id === focus)) {
    applyNativeCommentSelection(focus)
    const comment = targets.find((item) => item.id === focus)
    if (comment && state.settings.autoScroll) scrollRangeIntoView(comment)
  } else {
    clearProgrammaticCommentSelection()
  }
}

async function relaySelection(intent: WebNoteFrameSelectionIntent, selectionText?: string): Promise<void> {
  if (intent === 'clear') {
    if (!toolbarVisible) return
    toolbarVisible = false
    await sendMessage({ type: 'WEB_NOTES_FRAME_SELECTION', intent: 'clear', frameUrl: location.href })
    return
  }
  const point = lastPointer
  const captured =
    intent === 'add-note'
      ? null
      : captureSelection() ?? (selectionText ? captureSelectionFromText(selectionText, point) : null)
  const rect = captured?.rect ?? { left: point.x, top: point.y, width: 24, height: 20 }
  const text = captured?.text ?? (selectionText ? selectionText.trim() : '')
  const anchor = captured?.anchor ?? (intent === 'add-note' ? captureLocation(point) : { type: 'text' as const, exactText: text })
  if (intent === 'toolbar') toolbarVisible = true
  await sendMessage({
    type: 'WEB_NOTES_FRAME_SELECTION',
    intent,
    text,
    rect,
    anchor,
    frameUrl: location.href,
  })
}

export async function reportFrameHover(
  id: string | null,
  rect?: { left: number; top: number; width: number; height: number },
  force = false,
): Promise<void> {
  if (!force && id === lastHoverId) return
  lastHoverId = id
  await sendMessage({
    type: 'WEB_NOTES_FRAME_HOVER',
    id,
    rect,
    frameUrl: location.href,
  })
}

export function handleFramePointerMove(x: number, y: number): Promise<void> {
  lastPointer = { x, y }
  if (!state?.settings.inPageCommentsVisible || !state.settings.hoverPreviews) {
    return lastHoverId ? reportFrameHover(null) : Promise.resolve()
  }
  if (lastResolved.length === 0) {
    return lastHoverId ? reportFrameHover(null) : Promise.resolve()
  }
  const id = hitResolvedComment(lastResolved, x, y)
  const item = id ? lastResolved.find((entry) => entry.commentId === id) : undefined
  const rect = item?.rects[0]
  return reportFrameHover(
    id,
    rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : undefined,
  )
}

export function syncFrameToolbarFromSelection(): Promise<void> {
  removeLegacyChip()
  const captured = captureSelection()
  if (!captured || !state || !selectionToolbarAllowed(state.settings)) {
    return relaySelection('clear')
  }
  return relaySelection('toolbar')
}

function scheduleSelectionCheck(delay = 10): void {
  if (selectionTimer != null) clearTimeout(selectionTimer)
  selectionTimer = setTimeout(() => {
    selectionTimer = null
    syncFrameToolbarFromSelection()
  }, delay)
}

function listen(target: EventTarget, type: string, handler: EventListener, options?: boolean | AddEventListenerOptions): void {
  target.addEventListener(type, handler, options)
  cleanups.push(() => target.removeEventListener(type, handler, options))
}

function activateFrameListeners(): void {
  if (listening) return
  listening = true
  listen(
    document,
    'mousedown',
    (event) => {
      const mouse = event as MouseEvent
      lastPointer = { x: mouse.clientX, y: mouse.clientY }
      pointerSelecting = mouse.button === 0
    },
    true,
  )
  listen(
    document,
    'mouseup',
    (event) => {
      const mouse = event as MouseEvent
      pointerSelecting = false
      lastPointer = { x: mouse.clientX, y: mouse.clientY }
      scheduleSelectionCheck(10)
    },
    true,
  )
  listen(document, 'selectionchange', () => {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) {
      if (selectionTimer != null) clearTimeout(selectionTimer)
      selectionTimer = null
      if (!pointerSelecting) void syncFrameToolbarFromSelection()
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
    if ((event as KeyboardEvent).key === 'Escape') {
      window.getSelection()?.removeAllRanges()
      void syncFrameToolbarFromSelection()
    }
  })
  listen(window, 'blur', () => {
    if (pointerSelecting) return
    if (!window.getSelection() || window.getSelection()?.isCollapsed) void syncFrameToolbarFromSelection()
    void reportFrameHover(null)
  })
  listen(
    document,
    'mousemove',
    (event) => {
      const mouse = event as MouseEvent
      if (mouse.buttons !== 0) return
      lastPointer = { x: mouse.clientX, y: mouse.clientY }
      if (hoverFrame != null) return
      hoverFrame = window.requestAnimationFrame(() => {
        hoverFrame = null
        void handleFramePointerMove(lastPointer.x, lastPointer.y)
      })
    },
    { passive: true },
  )
  listen(
    document,
    'scroll',
    () => {
      if (lastResolved.length === 0) return
      refreshResolvedRects(lastResolved)
      if (!lastHoverId) return
      const item = lastResolved.find((entry) => entry.commentId === lastHoverId)
      const rect = item?.rects[0]
      void reportFrameHover(
        lastHoverId,
        rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : undefined,
        true,
      )
    },
    { capture: true, passive: true },
  )
}

function ensureWatcher(): void {
  if (watcherStop) return
  watcherStop = watchWebNotes(() => {
    void loadFrameState().then((next) => {
      if (!isFeatureActive(next.settings, Boolean(next.incognito))) {
        unmountWebNotesFrameAgent()
        return
      }
      paintFrame()
    })
  })
}

export function applyFrameSync(payload: {
  settings?: WebNoteSettings
  comments?: WebNoteComment[]
  activeId?: string | null
}): void {
  if (payload.settings) {
    state = {
      settings: payload.settings,
      comments: payload.comments ?? state?.comments ?? [],
      incognito: state?.incognito,
    }
  } else if (payload.comments) {
    state = {
      settings: state?.settings ?? DEFAULT_WEB_NOTES_SETTINGS,
      comments: payload.comments,
      incognito: state?.incognito,
    }
  }
  if (payload.activeId !== undefined) activeId = payload.activeId
  paintFrame(payload.activeId)
}

export async function handleFrameCommand(
  intent: WebNoteIntent,
  click?: { x: number; y: number },
  selectionText?: string,
): Promise<void> {
  if (click) lastPointer = click
  if (TOP_INTENTS.has(intent)) {
    await sendMessage({ type: 'WEB_NOTES_COMMAND', intent, click, selectionText })
    return
  }
  await bootWebNotesFrameAgent()
  if (intent === 'add-note') {
    await relaySelection('add-note', selectionText)
    return
  }
  await relaySelection('add-comment', selectionText)
}

export async function bootWebNotesFrameAgent(): Promise<void> {
  if (isWebNotesTopFrame()) return
  if (!/^(https?|file):/i.test(location.href)) return
  const pointer = getWebNotesContextPointer(window)
  if (pointer) lastPointer = pointer
  removeLegacyChip()
  ensureWatcher()
  const next = await loadFrameState()
  if (!isFeatureActive(next.settings, Boolean(next.incognito))) {
    unmountWebNotesFrameAgent()
    return
  }
  activateFrameListeners()
  paintFrame()
  booted = true
}

export function unmountWebNotesFrameAgent(): void {
  for (const stop of cleanups) stop()
  cleanups = []
  listening = false
  booted = false
  toolbarVisible = false
  if (selectionTimer != null) clearTimeout(selectionTimer)
  selectionTimer = null
  if (hoverFrame != null) window.cancelAnimationFrame(hoverFrame)
  hoverFrame = null
  lastResolved = []
  lastHoverId = null
  removeLegacyChip()
  clearHighlights()
  clearProgrammaticCommentSelection()
  watcherStop?.()
  watcherStop = null
}

export function isWebNotesFrameAgentBooted(): boolean {
  return booted
}
