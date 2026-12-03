import { isExtensionMessage } from '@/core/messaging/types'
import { isWebNotesTopFrame } from '@/core/webNotes/frames'

import {
  applyFrameSync,
  bootWebNotesFrameAgent,
  handleFrameCommand,
} from './webNotes/frameAgent'
import {
  bootWebNotes,
  handleFrameHoverOnTop,
  handleFrameSelectionOnTop,
  handleWebNotesCommand,
  recordWebNotesContextPointer,
  unmountWebNotes,
} from './webNotes/runtime'

type WebNotesWindow = Window & {
  __TBX_WEB_NOTES_BOOTED__?: boolean
  __TBX_WEB_NOTES_MSG_BOUND__?: boolean
}

const win = window as WebNotesWindow

function bindContextPointer(): void {
  document.addEventListener(
    'contextmenu',
    (event) => {
      recordWebNotesContextPointer(event.clientX, event.clientY)
    },
    true,
  )
}

function bindTop(): void {
  if (win.__TBX_WEB_NOTES_BOOTED__) return
  win.__TBX_WEB_NOTES_BOOTED__ = true
  win.__TBX_WEB_NOTES_MSG_BOUND__ = true
  bindContextPointer()

  chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    if (!isExtensionMessage(raw)) return false
    switch (raw.type) {
      case 'WEB_NOTES_PING':
        sendResponse({ ok: true, data: { ready: true, top: true } })
        return false
      case 'WEB_NOTES_BOOT':
        void bootWebNotes(raw.intent ?? 'boot')
        sendResponse({ ok: true, data: { booted: true } })
        return false
      case 'WEB_NOTES_COMMAND':
        void handleWebNotesCommand(raw.intent, raw.click, raw.selectionText)
        sendResponse({ ok: true, data: { handled: true } })
        return false
      case 'WEB_NOTES_FRAME_SELECTION':
        void handleFrameSelectionOnTop({
          intent: raw.intent,
          text: raw.text,
          rect: raw.rect,
          anchor: raw.anchor,
          frameUrl: raw.frameUrl,
        })
        sendResponse({ ok: true, data: { handled: true } })
        return false
      case 'WEB_NOTES_FRAME_HOVER':
        void handleFrameHoverOnTop({
          id: raw.id,
          rect: raw.rect,
          frameUrl: raw.frameUrl,
        })
        sendResponse({ ok: true, data: { handled: true } })
        return false
      case 'WEB_NOTES_UNMOUNT':
        unmountWebNotes()
        sendResponse({ ok: true, data: { unmounted: true } })
        return false
      default:
        return false
    }
  })

  void bootWebNotes('boot')
}

function bindFrame(): void {
  if (win.__TBX_WEB_NOTES_BOOTED__) return
  win.__TBX_WEB_NOTES_BOOTED__ = true
  win.__TBX_WEB_NOTES_MSG_BOUND__ = true
  bindContextPointer()

  chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    if (!isExtensionMessage(raw)) return false
    switch (raw.type) {
      case 'WEB_NOTES_PING':
        sendResponse({ ok: true, data: { ready: true, top: false } })
        return false
      case 'WEB_NOTES_BOOT':
        void bootWebNotesFrameAgent()
        sendResponse({ ok: true, data: { booted: true } })
        return false
      case 'WEB_NOTES_COMMAND':
        void handleFrameCommand(raw.intent, raw.click, raw.selectionText)
        sendResponse({ ok: true, data: { handled: true } })
        return false
      case 'WEB_NOTES_FRAME_SYNC':
        applyFrameSync({
          settings: raw.settings,
          comments: raw.comments,
          activeId: raw.activeId,
        })
        sendResponse({ ok: true, data: { synced: true } })
        return false
      default:
        return false
    }
  })

  void bootWebNotesFrameAgent()
}

if (isWebNotesTopFrame()) bindTop()
else bindFrame()
