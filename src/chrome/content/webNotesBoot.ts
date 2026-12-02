import { isExtensionMessage } from '@/core/messaging/types'

import {
  bootWebNotes,
  handleWebNotesCommand,
  recordWebNotesContextPointer,
  unmountWebNotes,
} from './webNotes/runtime'

type WebNotesWindow = Window & {
  __TBX_WEB_NOTES_BOOTED__?: boolean
  __TBX_WEB_NOTES_MSG_BOUND__?: boolean
}

const win = window as WebNotesWindow

if (window === window.top && !win.__TBX_WEB_NOTES_BOOTED__) {
  win.__TBX_WEB_NOTES_BOOTED__ = true
  win.__TBX_WEB_NOTES_MSG_BOUND__ = true

  document.addEventListener(
    'contextmenu',
    (event) => {
      recordWebNotesContextPointer(event.clientX, event.clientY)
    },
    true,
  )

  chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    if (!isExtensionMessage(raw)) return false
    switch (raw.type) {
      case 'WEB_NOTES_PING':
        sendResponse({ ok: true, data: { ready: true } })
        return false
      case 'WEB_NOTES_BOOT':
        void bootWebNotes(raw.intent ?? 'boot')
        sendResponse({ ok: true, data: { booted: true } })
        return false
      case 'WEB_NOTES_COMMAND':
        void handleWebNotesCommand(raw.intent, raw.click, raw.selectionText)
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
