import { beforeEach, describe, expect, it, vi } from 'vitest'

import { syncMsimIdentityScript } from '@/chrome/background/responsiveViewer/identityScript'
import {
  clearOverlaySession,
  markOverlaySession,
} from '@/chrome/background/responsiveViewer/overlaySession'
import { resetChromeMockStorage } from './setup'

type RegisteredScriptMock = {
  mockImplementation: (implementation: () => unknown) => void
}

function registeredScriptsMock(): RegisteredScriptMock {
  return chrome.scripting.getRegisteredContentScripts as unknown as RegisteredScriptMock
}

describe('simulator identity registration', () => {
  beforeEach(() => {
    resetChromeMockStorage()
    vi.clearAllMocks()
    registeredScriptsMock().mockImplementation(() => Promise.resolve([]))
  })

  it('does not register the MAIN-world identity script without an overlay session', async () => {
    await syncMsimIdentityScript()

    expect(chrome.scripting.registerContentScripts).not.toHaveBeenCalled()
    expect(chrome.scripting.unregisterContentScripts).not.toHaveBeenCalled()
  })

  it('registers for active sessions and unregisters after the last session closes', async () => {
    await markOverlaySession(7, { previewUrl: 'https://example.com/' })
    await syncMsimIdentityScript()

    expect(chrome.scripting.registerContentScripts).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'msim-identity',
        allFrames: true,
        runAt: 'document_start',
        world: 'MAIN',
      }),
    ])

    await clearOverlaySession(7)
    registeredScriptsMock().mockImplementation(() =>
      Promise.resolve([{ id: 'msim-identity' } as chrome.scripting.RegisteredContentScript]),
    )
    await syncMsimIdentityScript()

    expect(chrome.scripting.unregisterContentScripts).toHaveBeenCalledWith({ ids: ['msim-identity'] })
  })
})
