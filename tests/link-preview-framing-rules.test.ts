import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  buildLinkPreviewCookieRule,
  buildLinkPreviewFramingRules,
  LINK_PREVIEW_FRAMING_RULE_ID,
  LINK_PREVIEW_COOKIE_RULE_ID_BASE,
  setLinkPreviewFramingAllowed,
  updateLinkPreviewFramingTarget,
} from '@/chrome/background/linkPreview/framing'

describe('link preview framing rules', () => {
  beforeEach(async () => {
    await setLinkPreviewFramingAllowed(false)
    vi.mocked(chrome.declarativeNetRequest.updateSessionRules).mockClear()
    ;(
      chrome.permissions.contains as unknown as { mockResolvedValue: (value: boolean) => void }
    ).mockResolvedValue(false)
    vi.mocked(chrome.cookies.getAll).mockClear()
  })

  it('strips frame-blocking headers for extension-origin preview requests only', () => {
    expect(buildLinkPreviewFramingRules()).toEqual([
      expect.objectContaining({
        id: LINK_PREVIEW_FRAMING_RULE_ID,
        action: {
          type: 'modifyHeaders',
          responseHeaders: [
            { header: 'x-frame-options', operation: 'remove' },
            { header: 'content-security-policy', operation: 'remove' },
            { header: 'content-security-policy-report-only', operation: 'remove' },
            { header: 'cross-origin-embedder-policy', operation: 'remove' },
            { header: 'cross-origin-opener-policy', operation: 'remove' },
            { header: 'cross-origin-resource-policy', operation: 'remove' },
          ],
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
      removeRuleIds: expect.arrayContaining([LINK_PREVIEW_FRAMING_RULE_ID]),
      addRules: expect.any(Array),
    })

    vi.mocked(chrome.declarativeNetRequest.updateSessionRules).mockClear()
    await setLinkPreviewFramingAllowed(false)
    expect(chrome.declarativeNetRequest.updateSessionRules).toHaveBeenCalledWith({
      removeRuleIds: expect.arrayContaining([LINK_PREVIEW_FRAMING_RULE_ID]),
      addRules: [],
    })
  })

  it('scopes cookie replay to the preview origin and its same-origin resources', () => {
    expect(buildLinkPreviewCookieRule('https://jenkins.test/job/one', 'JSESSIONID=abc')).toEqual(
      expect.objectContaining({
        id: LINK_PREVIEW_COOKIE_RULE_ID_BASE,
        action: {
          type: 'modifyHeaders',
          requestHeaders: [{ header: 'cookie', operation: 'set', value: 'JSESSIONID=abc' }],
        },
        condition: {
          requestDomains: ['jenkins.test'],
          initiatorDomains: ['test-extension-id', 'jenkins.test'],
          resourceTypes: [
            'sub_frame',
            'stylesheet',
            'script',
            'image',
            'font',
            'media',
            'xmlhttprequest',
            'other',
          ],
          urlFilter: '|https://jenkins.test/',
        },
      }),
    )
  })

  it('adds cookie rules only after the optional cookies permission is granted', async () => {
    ;(
      chrome.permissions.contains as unknown as { mockResolvedValue: (value: boolean) => void }
    ).mockResolvedValue(true)
    ;(
      chrome.cookies.getAll as unknown as {
        mockResolvedValue: (value: chrome.cookies.Cookie[]) => void
      }
    ).mockResolvedValue([{ name: 'JSESSIONID', value: 'abc', path: '/' } as chrome.cookies.Cookie])

    await updateLinkPreviewFramingTarget({
      allowed: true,
      active: true,
      clientId: 'preview-one',
      url: 'https://jenkins.test/job/one',
      useSessionCookies: true,
    })

    const call = vi.mocked(chrome.declarativeNetRequest.updateSessionRules).mock.calls.at(-1)?.[0]
    expect(call?.addRules).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: LINK_PREVIEW_COOKIE_RULE_ID_BASE })]),
    )
    expect(chrome.cookies.getAll).toHaveBeenCalledWith({ url: 'https://jenkins.test/job/one' })
  })

  it('keeps the newest navigation target when an older target is cleaned up late', async () => {
    ;(
      chrome.permissions.contains as unknown as { mockResolvedValue: (value: boolean) => void }
    ).mockResolvedValue(true)
    ;(
      chrome.cookies.getAll as unknown as {
        mockResolvedValue: (value: chrome.cookies.Cookie[]) => void
      }
    ).mockResolvedValue([{ name: 'JSESSIONID', value: 'abc', path: '/' } as chrome.cookies.Cookie])

    await updateLinkPreviewFramingTarget({
      allowed: true,
      active: true,
      clientId: 'preview-navigation',
      url: 'https://jenkins.test/job/one',
      useSessionCookies: true,
    })
    await updateLinkPreviewFramingTarget({
      allowed: true,
      active: true,
      clientId: 'preview-navigation',
      url: 'https://another.test/job/two',
      useSessionCookies: true,
    })
    await updateLinkPreviewFramingTarget({
      allowed: true,
      active: false,
      clientId: 'preview-navigation',
      url: 'https://jenkins.test/job/one',
      useSessionCookies: true,
    })

    const call = vi.mocked(chrome.declarativeNetRequest.updateSessionRules).mock.calls.at(-1)?.[0]
    expect(call?.addRules).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: expect.objectContaining({
            requestHeaders: [{ header: 'cookie', operation: 'set', value: 'JSESSIONID=abc' }],
          }),
          condition: expect.objectContaining({
            urlFilter: '|https://another.test/',
          }),
        }),
      ]),
    )
  })
})
