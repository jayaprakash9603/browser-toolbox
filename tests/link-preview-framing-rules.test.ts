import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  buildLinkPreviewFramingRules,
  LINK_PREVIEW_FRAMING_RULE_ID,
  setLinkPreviewFramingAllowed,
} from '@/chrome/background/linkPreview/framing'

describe('link preview framing rules', () => {
  beforeEach(() => {
    vi.mocked(chrome.declarativeNetRequest.updateSessionRules).mockClear()
  })

  it('removes X-Frame-Options for extension-origin preview requests only', () => {
    expect(buildLinkPreviewFramingRules()).toEqual([
      expect.objectContaining({
        id: LINK_PREVIEW_FRAMING_RULE_ID,
        action: {
          type: 'modifyHeaders',
          responseHeaders: [{ header: 'x-frame-options', operation: 'remove' }],
        },
        condition: {
          initiatorDomains: ['test-extension-id'],
          resourceTypes: ['sub_frame', 'xmlhttprequest'],
        },
      }),
    ])
  })

  it('enables and removes the session rule without affecting other rule ids', async () => {
    await setLinkPreviewFramingAllowed(true)
    expect(chrome.declarativeNetRequest.updateSessionRules).toHaveBeenCalledWith({
      removeRuleIds: [LINK_PREVIEW_FRAMING_RULE_ID],
      addRules: expect.any(Array),
    })

    vi.mocked(chrome.declarativeNetRequest.updateSessionRules).mockClear()
    await setLinkPreviewFramingAllowed(false)
    expect(chrome.declarativeNetRequest.updateSessionRules).toHaveBeenCalledWith({
      removeRuleIds: [LINK_PREVIEW_FRAMING_RULE_ID],
      addRules: [],
    })
  })
})
