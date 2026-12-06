import { dispatchMsimRuntimeMessage } from './msimDispatch'
import { syncMsimIdentityScript } from './identityScript'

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
  void syncMsimIdentityScript()
}
