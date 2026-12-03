import { listOverlaySessions } from './overlaySession'

const IDENTITY_SCRIPT_ID = 'msim-identity'
const IDENTITY_SCRIPT_FILE = 'content/msim-identity.js'

let syncQueue: Promise<void> = Promise.resolve()

async function reconcileIdentityScript(): Promise<void> {
  const scripting = chrome.scripting
  if (!scripting?.registerContentScripts || !scripting.getRegisteredContentScripts) return

  const existing = await scripting.getRegisteredContentScripts({ ids: [IDENTITY_SCRIPT_ID] })
  const sessions = await listOverlaySessions()
  if (sessions.length === 0) {
    if (existing.length) await scripting.unregisterContentScripts({ ids: [IDENTITY_SCRIPT_ID] })
    return
  }

  const script: chrome.scripting.RegisteredContentScript = {
    id: IDENTITY_SCRIPT_ID,
    js: [IDENTITY_SCRIPT_FILE],
    matches: ['http://*/*', 'https://*/*'],
    allFrames: true,
    runAt: 'document_start',
    world: 'MAIN',
  }
  if (existing.length) await scripting.updateContentScripts([script])
  else await scripting.registerContentScripts([script])
}

/** Reconciles persisted overlay sessions with MV3's worker-lifetime script registry. */
export function syncMsimIdentityScript(): Promise<void> {
  syncQueue = syncQueue
    .then(reconcileIdentityScript)
    .catch((error) => {
      console.warn('[simulator] identity script registration failed', error)
    })
  return syncQueue
}
