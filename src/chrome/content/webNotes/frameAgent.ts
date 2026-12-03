import { sendMessage } from '@/core/messaging'
import {
  DEFAULT_WEB_NOTES_SETTINGS,
  WEB_NOTES_FRAME_CHIP_ID,
  WEB_NOTES_Z_INDEX,
  commentBelongsToFrame,
  isWebNotesTopFrame,
  watchWebNotes,
} from '@/core/webNotes'
import { isFeatureActive } from '@/core/webNotes/settings'
import type { WebNoteComment, WebNoteIntent, WebNoteSettings } from '@/core/webNotes/types'

import {
  applyNativeCommentSelection,
  clearHighlights,
  clearProgrammaticCommentSelection,
  getDocumentTextMap,
  invalidateDocumentTextMap,
  paintResolved,
  resolveComments,
  scrollRangeIntoView,
} from './highlights'
import { captureLocation, captureSelection, captureSelectionFromText } from './selection'

interface FramePageState {
  settings: WebNoteSettings
  comments: WebNoteComment[]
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

function frameComments(comments: WebNoteComment[]): WebNoteComment[] {
  return comments.filter((item) => !item.isDeleted && commentBelongsToFrame(item, location.href, false))
}

function hideChip(): void {
  document.getElementById(WEB_NOTES_FRAME_CHIP_ID)?.remove()
}

function addChipButton(bar: HTMLElement, label: string, onClick: () => void): void {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.style.cssText =
    'appearance:none;margin:0;border:0;border-radius:8px;padding:6px 10px;background:#111827;color:#fff;font:600 12px/1.2 system-ui,sans-serif;cursor:pointer'
  button.addEventListener('mousedown', (event) => event.preventDefault())
  button.addEventListener('click', (event) => {
    event.preventDefault()
    event.stopPropagation()
    onClick()
  })
  bar.appendChild(button)
}

function showChip(rect: { left: number; top: number; width: number; height: number }): void {
  hideChip()
  if (!state?.settings.selectionToolbarEnabled || !state.settings.textCommentsEnabled) return
  const host = document.createElement('div')
  host.id = WEB_NOTES_FRAME_CHIP_ID
  host.setAttribute('data-one-panel', 'web-notes-chip')
  const top = Math.min(window.innerHeight - 48, Math.max(8, rect.top + rect.height + 8))
  const left = Math.min(window.innerWidth - 220, Math.max(8, rect.left))
  host.style.cssText =
    `all:initial;position:fixed;z-index:${WEB_NOTES_Z_INDEX};left:${left}px;top:${top}px;pointer-events:auto`
  const shadow = host.attachShadow({ mode: 'open' })
  const bar = document.createElement('div')
  bar.setAttribute('data-wn-ui', 'frame-chip')
  bar.style.cssText =
    'display:flex;gap:6px;padding:4px;border-radius:10px;background:#fff;border:1px solid rgba(15,23,42,.12);box-shadow:0 8px 24px rgba(15,23,42,.16)'
  if (state.settings.textCommentsEnabled) {
    addChipButton(bar, 'Add comment', () => {
      hideChip()
      void relaySelection('add-comment')
    })
  }
  if (state.settings.locationNotesEnabled) {
    addChipButton(bar, 'Add note', () => {
      hideChip()
      void relaySelection('add-note')
    })
  }
  if (!bar.childElementCount) return
  shadow.appendChild(bar)
  ;(document.documentElement ?? document.body).appendChild(host)
}

async function loadFrameState(): Promise<FramePageState> {
  const loaded = await sendMessage<FramePageState & { unsupported?: boolean; incognito?: boolean }>({
    type: 'WEB_NOTES_GET_STATE',
  })
  const settings = loaded?.settings ?? DEFAULT_WEB_NOTES_SETTINGS
  const next: FramePageState = {
    settings,
    comments: loaded?.comments ?? [],
  }
  state = next
  return next
}

function paintFrame(active?: string | null): void {
  if (!state || !isFeatureActive(state.settings, false) || !state.settings.inPageCommentsVisible) {
    clearHighlights()
    clearProgrammaticCommentSelection()
    return
  }
  const targets = frameComments(state.comments)
  if (targets.length === 0) {
    clearHighlights()
    return
  }
  invalidateDocumentTextMap()
  const resolved = resolveComments(targets, state.settings, getDocumentTextMap())
  paintResolved(resolved, state.settings, null, null)
  const focus = active ?? activeId
  if (focus && state.settings.highlightActive !== false && targets.some((item) => item.id === focus)) {
    applyNativeCommentSelection(focus)
    const comment = targets.find((item) => item.id === focus)
    if (comment && state.settings.autoScroll) scrollRangeIntoView(comment)
  } else {
    clearProgrammaticCommentSelection()
  }
}

async function relaySelection(intent: 'toolbar' | 'add-comment' | 'add-note', selectionText?: string): Promise<void> {
  const point = lastPointer
  const captured =
    intent === 'add-note'
      ? null
      : captureSelection() ?? (selectionText ? captureSelectionFromText(selectionText, point) : null)
  const rect = captured?.rect ?? { left: point.x, top: point.y, width: 24, height: 20 }
  const text = captured?.text ?? (selectionText ? selectionText.trim() : '')
  const anchor = captured?.anchor ?? (intent === 'add-note' ? captureLocation(point) : { type: 'text' as const, exactText: text })
  await sendMessage({
    type: 'WEB_NOTES_FRAME_SELECTION',
    intent,
    text,
    rect,
    anchor,
    frameUrl: location.href,
  })
}

function onFrameSelection(): void {
  if (!state?.settings.selectionToolbarEnabled || !state.settings.textCommentsEnabled) {
    hideChip()
    return
  }
  const captured = captureSelection()
  if (!captured) {
    hideChip()
    return
  }
  showChip(captured.rect)
  void relaySelection('toolbar')
}

function scheduleSelectionCheck(delay = 10): void {
  if (selectionTimer != null) clearTimeout(selectionTimer)
  selectionTimer = setTimeout(() => {
    selectionTimer = null
    onFrameSelection()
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
      const target = mouse.target
      if (target instanceof Element && target.closest(`#${WEB_NOTES_FRAME_CHIP_ID}`)) return
      if (document.getElementById(WEB_NOTES_FRAME_CHIP_ID) && !pointerSelecting) hideChip()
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
      hideChip()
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
    if ((event as KeyboardEvent).key === 'Escape') hideChip()
  })
}

function ensureWatcher(): void {
  if (watcherStop) return
  watcherStop = watchWebNotes(() => {
    void loadFrameState().then(() => paintFrame())
  })
}

export function applyFrameSync(payload: {
  settings?: WebNoteSettings
  comments?: WebNoteComment[]
  activeId?: string | null
}): void {
  if (payload.settings) state = { settings: payload.settings, comments: payload.comments ?? state?.comments ?? [] }
  else if (payload.comments) state = { settings: state?.settings ?? DEFAULT_WEB_NOTES_SETTINGS, comments: payload.comments }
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
  hideChip()
  if (intent === 'add-note') {
    await relaySelection('add-note', selectionText)
    return
  }
  await relaySelection('add-comment', selectionText)
}

export async function bootWebNotesFrameAgent(): Promise<void> {
  if (isWebNotesTopFrame()) return
  if (!/^(https?|file):/i.test(location.href)) return
  ensureWatcher()
  const next = await loadFrameState()
  if (!isFeatureActive(next.settings, false)) {
    hideChip()
    clearHighlights()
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
  if (selectionTimer != null) clearTimeout(selectionTimer)
  selectionTimer = null
  hideChip()
  clearHighlights()
  clearProgrammaticCommentSelection()
  watcherStop?.()
  watcherStop = null
}

export function isWebNotesFrameAgentBooted(): boolean {
  return booted
}
