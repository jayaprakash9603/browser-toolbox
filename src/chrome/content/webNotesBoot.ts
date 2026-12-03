import { isExtensionMessage } from '@/core/messaging/types'
import { isWebNotesTopFrame } from '@/core/webNotes/frames'

import {
  claimWebNotesMessageOwner,
  hasWebNotesMessageOwner,
  setWebNotesContextPointer,
  type WebNotesWindow,
} from './webNotes/ownership'

type WebNotesRuntime = typeof import('./webNotes/runtime')
type WebNotesFrameAgent = typeof import('./webNotes/frameAgent')

let runtimePromise: Promise<WebNotesRuntime> | null = null
let frameAgentPromise: Promise<WebNotesFrameAgent> | null = null

function loadRuntime(): Promise<WebNotesRuntime> {
  return (runtimePromise ??= import('./webNotes/runtime'))
}

function loadFrameAgent(): Promise<WebNotesFrameAgent> {
  return (frameAgentPromise ??= import('./webNotes/frameAgent'))
}

const win = window as WebNotesWindow

function bindContextPointer(): void {
  document.addEventListener(
    'contextmenu',
    (event) => {
      setWebNotesContextPointer(window, event.clientX, event.clientY)
    },
    true,
  )
}

function bindTop(): void {
  if (win.__TBX_WEB_NOTES_BOOTED__ || hasWebNotesMessageOwner(win)) return
  win.__TBX_WEB_NOTES_BOOTED__ = true
  claimWebNotesMessageOwner(win)
  bindContextPointer()

  chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    if (!isExtensionMessage(raw)) return false
    switch (raw.type) {
      case 'WEB_NOTES_PING':
        sendResponse({ ok: true, data: { ready: true, top: true } })
        return false
      case 'WEB_NOTES_BOOT':
        void loadRuntime()
          .then(({ bootWebNotes }) => bootWebNotes(raw.intent ?? 'boot'))
          .catch(() => undefined)
        sendResponse({ ok: true, data: { booted: true } })
        return false
      case 'WEB_NOTES_COMMAND':
        void loadRuntime()
          .then(({ handleWebNotesCommand }) => handleWebNotesCommand(raw.intent, raw.click, raw.selectionText))
          .catch(() => undefined)
        sendResponse({ ok: true, data: { handled: true } })
        return false
      case 'WEB_NOTES_FRAME_SELECTION':
        void loadRuntime()
          .then(({ handleFrameSelectionOnTop }) =>
            handleFrameSelectionOnTop({
              intent: raw.intent,
              text: raw.text,
              rect: raw.rect,
              anchor: raw.anchor,
              frameUrl: raw.frameUrl,
            }),
          )
          .catch(() => undefined)
        sendResponse({ ok: true, data: { handled: true } })
        return false
      case 'WEB_NOTES_FRAME_HOVER':
        void loadRuntime()
          .then(({ handleFrameHoverOnTop }) =>
            handleFrameHoverOnTop({
              id: raw.id,
              rect: raw.rect,
              frameUrl: raw.frameUrl,
            }),
          )
          .catch(() => undefined)
        sendResponse({ ok: true, data: { handled: true } })
        return false
      case 'WEB_NOTES_UNMOUNT':
        void loadRuntime()
          .then(({ unmountWebNotes }) => unmountWebNotes())
          .catch(() => undefined)
        sendResponse({ ok: true, data: { unmounted: true } })
        return false
      default:
        return false
    }
  })
}

function bindFrame(): void {
  if (win.__TBX_WEB_NOTES_BOOTED__ || hasWebNotesMessageOwner(win)) return
  win.__TBX_WEB_NOTES_BOOTED__ = true
  claimWebNotesMessageOwner(win)
  bindContextPointer()

  chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    if (!isExtensionMessage(raw)) return false
    switch (raw.type) {
      case 'WEB_NOTES_PING':
        sendResponse({ ok: true, data: { ready: true, top: false } })
        return false
      case 'WEB_NOTES_BOOT':
        void loadFrameAgent()
          .then(({ bootWebNotesFrameAgent }) => bootWebNotesFrameAgent())
          .catch(() => undefined)
        sendResponse({ ok: true, data: { booted: true } })
        return false
      case 'WEB_NOTES_COMMAND':
        void loadFrameAgent()
          .then(({ handleFrameCommand }) => handleFrameCommand(raw.intent, raw.click, raw.selectionText))
          .catch(() => undefined)
        sendResponse({ ok: true, data: { handled: true } })
        return false
      case 'WEB_NOTES_FRAME_SYNC':
        void loadFrameAgent()
          .then(({ applyFrameSync }) =>
            applyFrameSync({
              settings: raw.settings,
              comments: raw.comments,
              activeId: raw.activeId,
            }),
          )
          .catch(() => undefined)
        sendResponse({ ok: true, data: { synced: true } })
        return false
      default:
        return false
    }
  })
}

if (isWebNotesTopFrame()) bindTop()
else bindFrame()
