import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ADBLOCK_SITE_MENU_ID,
  ELEMENT_INSPECTOR_MENU_ID,
  FONT_INSPECTOR_MENU_ID,
  handleSiteQuickActionClick,
  registerSiteQuickActionMenuSync,
  refreshSiteQuickActionMenus,
} from '@/chrome/background/siteQuickActions'
import { addAllowlistHost } from '@/core/adblock'
import { markOverlaySession } from '@/chrome/background/responsiveViewer/overlaySession'
import { toggleElementInspectorForTab } from '@/chrome/background/elementInspector'
import { writeElementInspectorTab } from '@/core/design/elementInspectorState'
import { FONT_INSPECTOR_SESSION_KEY, writeFontInspectorTab } from '@/core/design/fontInspectorState'
import { registerToolStateSync, syncToolStateForTab } from '@/chrome/background/toolStateSync'
import { resetChromeMockStorage } from './setup'

vi.mock('@/core/adblock', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/adblock')>()
  return {
    ...actual,
    addAllowlistHost: vi.fn(async () => ({
      enabled: true,
      allowlist: ['example.com'],
      lists: actual.DEFAULT_ADBLOCK_STATE.lists,
      youtubeEnabled: true,
      cookieBanners: true,
      distractions: true,
    })),
    removeAllowlistHost: vi.fn(async () => actual.DEFAULT_ADBLOCK_STATE),
    updateAdblockState: vi.fn(async (patch) => ({
      ...actual.DEFAULT_ADBLOCK_STATE,
      ...patch,
    })),
    getAdblockState: vi.fn(async () => ({ ...actual.DEFAULT_ADBLOCK_STATE, enabled: true })),
    isBlockingActiveForUrl: vi.fn(() => true),
  }
})

vi.mock('@/chrome/background/fontInspector', () => ({
  pushFontInspectorToTab: vi.fn(async () => undefined),
  resolveFontInspectorForTab: vi.fn(async () => false),
  toggleFontInspectorForTab: vi.fn(async () => true),
}))

vi.mock('@/chrome/background/elementInspector', () => ({
  resolveElementInspectorForTab: vi.fn(async () => false),
  toggleElementInspectorForTab: vi.fn(async () => true),
}))

describe('site quick actions', () => {
  beforeEach(() => {
    resetChromeMockStorage()
    vi.clearAllMocks()
    chrome.contextMenus.update = vi.fn()
  })

  it('toggles adblock allowlist for the tab host', async () => {
    const handled = await handleSiteQuickActionClick(ADBLOCK_SITE_MENU_ID, {
      id: 1,
      url: 'https://example.com/path',
    } as chrome.tabs.Tab)
    expect(handled).toBe(true)
    expect(addAllowlistHost).toHaveBeenCalledWith('example.com')
  })

  it('shows the element inspector menu when the simulator overlay is not open', async () => {
    await refreshSiteQuickActionMenus({ id: 12, url: 'https://example.com/path' } as chrome.tabs.Tab)
    expect(chrome.contextMenus.update).toHaveBeenCalledWith(
      ELEMENT_INSPECTOR_MENU_ID,
      expect.objectContaining({ visible: true }),
    )
  })

  it('reflects the font inspector session state in the context menu', async () => {
    await writeFontInspectorTab(12, true)
    await refreshSiteQuickActionMenus({ id: 12, url: 'https://example.com/path' } as chrome.tabs.Tab)
    expect(chrome.contextMenus.update).toHaveBeenCalledWith(
      FONT_INSPECTOR_MENU_ID,
      expect.objectContaining({ title: 'Disable font inspector' }),
    )
  })

  it('reflects the element inspector session state in the context menu', async () => {
    await writeElementInspectorTab(12, true)
    await refreshSiteQuickActionMenus({ id: 12, url: 'https://example.com/path' } as chrome.tabs.Tab)
    expect(chrome.contextMenus.update).toHaveBeenCalledWith(
      ELEMENT_INSPECTOR_MENU_ID,
      expect.objectContaining({ title: 'Disable element inspector' }),
    )
  })

  it('notifies registered tool state syncers for the changed tab', async () => {
    const syncer = vi.fn()
    const unregister = registerToolStateSync(syncer)
    await syncToolStateForTab(12)
    unregister()
    expect(syncer).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
  })

  it('hides the element inspector menu while the mobile simulator overlay is open', async () => {
    const tab = { id: 12, url: 'https://example.com/path' } as chrome.tabs.Tab
    await markOverlaySession(12, { previewUrl: 'https://example.com/path' })
    await refreshSiteQuickActionMenus(tab)
    expect(chrome.contextMenus.update).toHaveBeenCalledWith(
      ELEMENT_INSPECTOR_MENU_ID,
      expect.objectContaining({ visible: false }),
    )
  })

  it('does not toggle the element inspector from the menu while the overlay is open', async () => {
    const tab = { id: 12, url: 'https://example.com/path' } as chrome.tabs.Tab
    await markOverlaySession(12, { previewUrl: 'https://example.com/path' })
    const handled = await handleSiteQuickActionClick(ELEMENT_INSPECTOR_MENU_ID, tab)
    expect(handled).toBe(true)
    expect(toggleElementInspectorForTab).not.toHaveBeenCalled()
  })

  it('refreshes context-menu state when a tool session changes', async () => {
    let onChanged:
      | Parameters<typeof chrome.storage.onChanged.addListener>[0]
      | undefined
    const addListener = vi.spyOn(chrome.storage.onChanged, 'addListener').mockImplementation((listener) => {
      onChanged = listener
    })
    try {
      registerSiteQuickActionMenuSync()
      await writeFontInspectorTab(1, true)
      onChanged?.(
        {
          [FONT_INSPECTOR_SESSION_KEY]: {
            oldValue: {},
            newValue: { '1': true },
          },
        },
        'session',
      )
      await vi.waitFor(() =>
        expect(chrome.contextMenus.update).toHaveBeenCalledWith(
          FONT_INSPECTOR_MENU_ID,
          expect.objectContaining({ title: 'Disable font inspector' }),
        ),
      )
    } finally {
      addListener.mockRestore()
    }
  })
})
