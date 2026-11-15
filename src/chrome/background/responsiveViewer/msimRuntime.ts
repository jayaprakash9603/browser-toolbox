import { dispatchMsimRuntimeMessage } from './msimDispatch'

const IDENTITY_SCRIPT_ID = 'msim-identity'
const IDENTITY_SCRIPT_FILE = 'content/msim-identity.js'

async function registerIdentityScript(): Promise<void> {
  const scripting = chrome.scripting
  if (!scripting?.registerContentScripts) return
  const script: chrome.scripting.RegisteredContentScript = {
    id: IDENTITY_SCRIPT_ID,
    js: [IDENTITY_SCRIPT_FILE],
    matches: ['http://*/*', 'https://*/*'],
    allFrames: true,
    runAt: 'document_start',
    world: 'MAIN',
  }
  try {
    const existing = await scripting.getRegisteredContentScripts({ ids: [IDENTITY_SCRIPT_ID] })
    if (existing.length) await scripting.updateContentScripts([script])
    else await scripting.registerContentScripts([script])
  } catch (error) {
    console.warn('[simulator] identity script registration failed', error)
  }
}

function isMsimRuntimeMessage(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false
  const message = raw as Record<string, unknown>
  return (
    '__bridge' in message ||
    '__offscreenOut' in message ||
    message.type === 'tab-capture' ||
    message.type === 'set-csp-mode' ||
    message.type === 'open-simulator' ||
    message.type === 'open-full-screen' ||
    message.type === 'open-full-in-page' ||
    message.type === 'overlay-closed' ||
    message.type === 'get-active-url'
  )
}

export function registerMsimRuntime(): void {
  chrome.runtime.onMessage.addListener((raw, sender, sendResponse) => {
    if (!isMsimRuntimeMessage(raw)) return false
    void dispatchMsimRuntimeMessage(raw, sender)
      .then((result) => {
        if (result !== undefined) sendResponse(result)
      })
      .catch((error: unknown) =>
        sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
      )
    return true
  })
  void registerIdentityScript()
}
