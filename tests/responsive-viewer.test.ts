import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildResponsiveViewerFramingRules } from '@/chrome/background/responsiveViewerFraming'
import {
  SIMULATOR_OPEN_PAGE,
  SIMULATOR_PARENT_ID,
  buildSimulatorMenus,
  handleSimulatorMenuClick,
  isSimulatorMenuItem,
  openSimulatorForTab,
} from '@/chrome/background/responsiveViewer/menus'
import {
  canOverlaySimulatorOnTab,
  handleOverlayAction,
  SIMULATOR_OVERLAY_HOST,
} from '@/chrome/background/responsiveViewer/overlay'
import { sessionPreviewUrl } from '@/chrome/background/responsiveViewer/overlayPersist'
import { handleOpenOverlayMessage } from '@/chrome/background/responsiveViewer/openSimulator'
import { keepSimulatorPopupInFrame } from '@/chrome/background/responsiveViewer/popupGuard'
import { markOverlaySession } from '@/chrome/background/responsiveViewer/overlaySession'
import {
  DEFAULT_DEVICE_ID,
  DEFAULT_SETTINGS,
  DEVICE_BY_ID,
  DEVICES,
  MAX_SIMULTANEOUS_DEVICES,
  breakpointFor,
  findDevice,
  importDeviceProfile,
  kindForWidth,
  normalizeUrl,
  orientedSize,
  parseSettings,
  resolveFrameFinish,
  viewportScale,
} from '@/tools/design/responsive-viewer/devices'
import {
  isSimulatorStudioSearch,
  simulatorStudioHash,
  studioParamsFromSearch,
} from '@/tools/design/responsive-viewer/studioUrl'
import { isSyncMessage } from '@/tools/design/responsive-viewer/sync'
import { CHASSIS } from '@/tools/design/responsive-viewer/chassis'
import { mockupFor, mockupOuterSize, mockupThumbUrl, orientedMockupInsets } from '@/tools/design/responsive-viewer/mockups'

describe('responsive viewer model', () => {
  it('strips frame-blocking response headers in preview session rules', () => {
    const rules = buildResponsiveViewerFramingRules()
    expect(rules).toHaveLength(2)
    const headers = rules[0].action.responseHeaders?.map((h) => h.header)
    expect(headers).toContain('x-frame-options')
    expect(headers).toContain('cross-origin-resource-policy')
  })

  it('normalizes typed addresses to http(s) URLs', () => {
    expect(normalizeUrl('example.com')).toBe('https://example.com/')
    expect(normalizeUrl('  https://cursor.com/dashboard?x=1 ')).toBe('https://cursor.com/dashboard?x=1')
    expect(normalizeUrl('localhost:5173/app')).toBe('http://localhost:5173/app')
    expect(normalizeUrl('chrome://extensions')).toBeNull()
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('not a url')).toBeNull()
    expect(normalizeUrl('')).toBeNull()
  })

  it('fits a viewport inside both the available width and height', () => {
    expect(viewportScale('fit', { width: 1920, height: 1080 }, { width: 480, maxHeight: 600 })).toBe(0.25)
    expect(viewportScale('fit', { width: 393, height: 852 }, { width: 600, maxHeight: 426 })).toBe(0.5)
    expect(viewportScale('fit', { width: 300, height: 300 }, { width: 900, maxHeight: 900 })).toBe(1)
    expect(viewportScale('fit', { width: 1000, height: 500 }, { width: null, maxHeight: 250 })).toBe(0.5)
    expect(viewportScale('0.75', { width: 1920, height: 1080 }, { width: 100, maxHeight: 100 })).toBe(0.75)
  })

  it('swaps dimensions when rotated and reports breakpoints', () => {
    const device = { id: 'p', label: 'P', kind: 'phone' as const, width: 393, height: 852 }
    expect(orientedSize(device, true)).toEqual({ width: 852, height: 393 })
    expect(breakpointFor(393)).toBe('xs')
    expect(breakpointFor(768)).toBe('md')
    expect(breakpointFor(1920)).toBe('2xl')
    expect(kindForWidth(820)).toBe('tablet')
  })

  it('restores saved settings and drops invalid entries', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('{bad')).toEqual(DEFAULT_SETTINGS)
    const restored = parseSettings(
      JSON.stringify({
        selected: ['iphone', 'gone', 'custom-1'],
        rotated: ['iphone'],
        custom: [
          { id: 'custom-1', label: 'Kiosk', kind: 'desktop', width: 1080, height: 1920 },
          { id: 'custom-2', label: 'Tiny', kind: 'phone', width: 10, height: 10 },
        ],
        zoom: '0.5',
        layout: 'row',
        frame: false,
        unblock: false,
      }),
    )
    expect(restored.selected).toEqual(['iphone', 'custom-1'])
    expect(restored.custom.map((d) => d.id)).toEqual(['custom-1'])
    expect(restored).toMatchObject({ zoom: '0.5', layout: 'row', frame: false, unblock: false, rotated: ['iphone'] })
    expect(restored.lastDevice).toBe('iphone')
    expect(restored.studioLayout).toBe('focus')
    expect(restored.studioTheme).toBe('light')
    expect(restored.mobileUa).toBe(false)
  })

  it('defaults new sessions to iPhone 16 Pro and keeps legacy ids', () => {
    expect(DEFAULT_SETTINGS.selected).toEqual([DEFAULT_DEVICE_ID])
    expect(DEFAULT_DEVICE_ID).toBe('iphone-16-pro')
    for (const id of ['iphone', 'ipad-mini', 'laptop', 'desktop', 'galaxy', 'pixel', 'iphone-16-pro']) {
      expect(DEVICE_BY_ID.has(id)).toBe(true)
    }
    expect(findDevice('iphone-16-pro')?.width).toBe(402)
    expect(findDevice('iphone-16-pro')?.specStatus).toBe('verified')
    expect(findDevice('galaxy-s26')?.specStatus).toBe('approximate')
    expect(DEVICES.length).toBeGreaterThan(40)
    expect(DEFAULT_SETTINGS.studioTheme).toBe('light')
    expect(DEFAULT_SETTINGS.presentation.background).toBe('white')
    expect(DEFAULT_SETTINGS.frameColor).toBe('auto')
    expect(resolveFrameFinish('auto', { frameColor: 'titanium' })).toBe('titanium')
    expect(resolveFrameFinish('black', { frameColor: 'titanium' })).toBe('black')
    expect(CHASSIS.titanium.fill.toLowerCase()).not.toContain('#d7c4ae')
    expect(CHASSIS.titanium.swatch).toBe('#322e38')
  })

  it('applies fold viewports and caps simultaneous devices', () => {
    const fold = findDevice('galaxy-z-fold')
    expect(fold).toBeTruthy()
    expect(orientedSize(fold!, false, true)).toEqual(fold!.folded)
    expect(orientedSize(fold!, false, false)).toEqual(fold!.unfolded)
    expect(MAX_SIMULTANEOUS_DEVICES).toBe(6)
    const restored = parseSettings(JSON.stringify({ selected: ['iphone', 'pixel', 'galaxy', 'ipad', 'laptop', 'desktop', 'iphone-se'] }))
    expect(restored.selected).toHaveLength(6)
  })

  it('imports a custom device profile as a new custom device', () => {
    const imported = importDeviceProfile(
      JSON.stringify({ id: 'iphone', label: 'Mine', kind: 'phone', width: 390, height: 844 }),
    )
    expect(imported?.custom).toBe(true)
    expect(imported?.id).not.toBe('iphone')
    expect(imported?.width).toBe(390)
    expect(importDeviceProfile('{"nope":true}')).toBeNull()
  })
})

describe('mobile simulator studio helpers', () => {
  afterEach(() => {
    document.querySelector(SIMULATOR_OVERLAY_HOST)?.remove()
    document.documentElement.style.overflow = ''
    vi.mocked(chrome.tabs.sendMessage).mockReset()
    vi.mocked(chrome.tabs.sendMessage).mockResolvedValue(undefined)
    vi.mocked(chrome.tabs.remove).mockReset()
    vi.mocked(chrome.tabs.remove).mockResolvedValue(undefined)
    vi.mocked(chrome.scripting.executeScript).mockReset()
    vi.mocked(chrome.scripting.executeScript).mockResolvedValue(undefined)
  })

  it('builds a chromeless studio hash and reads studio params', () => {
    expect(isSimulatorStudioSearch('studio=1&url=https%3A%2F%2Fexample.com')).toBe(true)
    expect(isSimulatorStudioSearch('')).toBe(false)
    expect(simulatorStudioHash({ url: 'https://example.com/', device: 'iphone-16-pro' })).toBe(
      '/tools/design/responsive-viewer?studio=1&url=https%3A%2F%2Fexample.com%2F&device=iphone-16-pro',
    )
    expect(simulatorStudioHash({ url: 'https://example.com/', layout: 'grid' })).toContain('layout=grid')
    expect(studioParamsFromSearch('?studio=1&url=https://example.com&device=pixel')).toEqual({
      url: 'https://example.com',
      device: 'pixel',
      layout: null,
    })
    expect(studioParamsFromSearch('?studio=1&layout=grid')).toMatchObject({ layout: 'grid' })
  })

  it('can set a shared iframe User-Agent on framing rules', () => {
    const rules = buildResponsiveViewerFramingRules('Mozilla/5.0 (iPhone)')
    expect(rules[0].action.requestHeaders?.some((header) => header.header === 'user-agent')).toBe(true)
  })

  it('registers a single clickable Mobile Simulator menu item', () => {
    const created: chrome.contextMenus.CreateProperties[] = []
    buildSimulatorMenus((properties) => {
      created.push(properties)
    })
    expect(created).toHaveLength(1)
    expect(created[0]?.id).toBe(SIMULATOR_PARENT_ID)
    expect(created[0]?.parentId).toBeUndefined()
    expect(created[0]?.contexts).toEqual(['all'])
    expect(isSimulatorMenuItem(SIMULATOR_PARENT_ID)).toBe(true)
    expect(isSimulatorMenuItem(SIMULATOR_OPEN_PAGE)).toBe(true)
    expect(isSimulatorMenuItem('toolbox.screenshot')).toBe(false)
  })

  it('ignores unrelated frame postMessages', () => {
    expect(isSyncMessage({ source: 'tbx-rv-sync', type: 'scroll', from: 'a', x: 0, y: 1 })).toBe(true)
    expect(isSyncMessage({ source: 'other', type: 'scroll' })).toBe(false)
  })

  it('remembers an active overlay per tab until close', async () => {
    const { markOverlaySession, getOverlaySession, clearOverlaySession } = await import(
      '@/chrome/background/responsiveViewer/overlaySession'
    )
    await markOverlaySession(12, { previewUrl: 'https://example.com/app', deviceId: 'iphone-16-pro' })
    await expect(getOverlaySession(12)).resolves.toMatchObject({
      previewUrl: 'https://example.com/app',
      deviceId: 'iphone-16-pro',
    })
    await clearOverlaySession(12)
    await expect(getOverlaySession(12)).resolves.toBeNull()
  })

  it('can strip frame headers for subframes in an overlay tab', async () => {
    const { setOverlayTabFraming, RV_OVERLAY_TAB_FRAMING_RULE_ID } = await import(
      '@/chrome/background/responsiveViewerFraming'
    )
    await setOverlayTabFraming(42, true)
    expect(chrome.declarativeNetRequest.updateSessionRules).toHaveBeenCalledWith(
      expect.objectContaining({
        addRules: expect.arrayContaining([
          expect.objectContaining({
            id: RV_OVERLAY_TAB_FRAMING_RULE_ID,
            condition: expect.objectContaining({ tabIds: [42], resourceTypes: ['sub_frame'] }),
          }),
        ]),
      }),
    )
    vi.mocked(chrome.declarativeNetRequest.updateSessionRules).mockClear()
    await setOverlayTabFraming(42, false)
    expect(chrome.declarativeNetRequest.updateSessionRules).toHaveBeenCalledWith({
      removeRuleIds: [RV_OVERLAY_TAB_FRAMING_RULE_ID],
      addRules: [],
    })
  })

  it('covers same-origin pages in an overlay and skips restricted or cross-origin targets', () => {
    expect(canOverlaySimulatorOnTab('https://example.com/a', 'https://example.com/b')).toBe(true)
    expect(canOverlaySimulatorOnTab('https://example.com/', 'https://other.example/')).toBe(false)
    expect(canOverlaySimulatorOnTab('chrome://extensions', 'https://example.com/')).toBe(false)
  })

  it('keeps the saved iframe preview URL when the host tab navigates', () => {
    expect(sessionPreviewUrl('https://example.com/dashboard', 'https://example.com/welcome')).toBe(
      'https://example.com/welcome',
    )
    expect(sessionPreviewUrl('chrome://extensions', 'https://example.com/welcome')).toBe('https://example.com/welcome')
  })

  it('restores the in-page simulator custom element after navigation', () => {
    const persist = readFileSync(resolve('src/chrome/background/responsiveViewer/overlayPersist.ts'), 'utf8')
    expect(persist).toContain('SIMULATOR_OVERLAY_HOST')
    expect(SIMULATOR_OVERLAY_HOST).toBe('mobile-sim-full')
  })

  it('maps catalog phones onto bundled photoreal frames', () => {
    const pro = mockupFor('iphone-16-pro')
    expect(pro?.source).toBe('mit')
    expect(pro?.file).toBe('iphone-16-pro.webp')
    expect(mockupFor('iphone-17-pro')?.file).toBe('iphone-16-pro.webp')
    expect(mockupFor('pixel')?.file).toBe('pixel-8.webp')
    expect(mockupFor('galaxy')?.file).toBeUndefined()
    expect(mockupFor('iphone-se')?.file).toBeUndefined()
    expect(mockupThumbUrl('iphone-16-pro')).toContain('simulator/frames/iphone-16-pro.webp')
    const rotated = orientedMockupInsets(pro!, true)
    expect(rotated.left).toBe(pro!.bottom)
    expect(rotated.top).toBe(pro!.left)
    const outer = mockupOuterSize({ width: 402, height: 874 }, pro!)
    expect(outer.width).toBeGreaterThan(402)
    expect(outer.height).toBeGreaterThan(874)
  })

  it('opens the in-page simulator from the context menu instead of a new tab', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    vi.mocked(chrome.tabs.sendMessage).mockResolvedValue(undefined)
    await handleSimulatorMenuClick(
      SIMULATOR_PARENT_ID,
      { menuItemId: SIMULATOR_PARENT_ID } as chrome.contextMenus.OnClickData,
      { id: 7, url: 'https://example.com/tools' } as chrome.tabs.Tab,
    )
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(
      7,
      { __msimFull: 'open', consented: true },
      { frameId: 0 },
    )
    expect(chrome.tabs.create).not.toHaveBeenCalled()
  })

  it('falls back to the mobile-simulator page on restricted pages', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    await handleSimulatorMenuClick(
      SIMULATOR_PARENT_ID,
      { menuItemId: SIMULATOR_PARENT_ID } as chrome.contextMenus.OnClickData,
      { id: 8, url: 'chrome://extensions' } as chrome.tabs.Tab,
    )
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: expect.stringContaining('simulator.html') })
  })

  it('opens the mobile-simulator page when overlay inject fails', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    vi.mocked(chrome.tabs.sendMessage).mockRejectedValue(new Error('Receiving end does not exist'))
    vi.mocked(chrome.runtime.getManifest).mockReturnValue({
      content_scripts: [{ js: ['msim-trigger.js'], matches: ['http://*/*', 'https://*/*'] }],
    } as chrome.runtime.Manifest)
    vi.mocked(chrome.scripting.executeScript).mockRejectedValue(new Error('Cannot access contents on the page'))
    const result = await openSimulatorForTab(
      { id: 11, url: 'https://example.com/tools' } as chrome.tabs.Tab,
      { url: 'https://example.com/tools', replace: true },
    )
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: expect.stringContaining('simulator.html') })
    expect(result).toMatchObject({ opened: 'tab', reason: 'inject-failed' })
  })

  it('overlays a matching website tab instead of opening another extension tab', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    vi.mocked(chrome.tabs.sendMessage).mockResolvedValue(undefined)
    vi.mocked(chrome.tabs.query).mockResolvedValueOnce([
      { id: 3, url: 'https://example.com/app', active: false } as chrome.tabs.Tab,
    ] as never)
    const result = await openSimulatorForTab(
      {
        id: 20,
        url: 'chrome-extension://test-extension-id/index.html#/tools/design/responsive-viewer',
      } as chrome.tabs.Tab,
      { url: 'https://example.com/app', replace: true },
    )
    expect(result).toEqual({ opened: 'overlay' })
    expect(chrome.tabs.create).not.toHaveBeenCalled()
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(
      3,
      { __msimFull: 'open', consented: true },
      { frameId: 0 },
    )
  })

  it('opens the overlay from Compact Viewer messages and reports fallback reasons', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    vi.mocked(chrome.tabs.sendMessage).mockResolvedValue(undefined)
    const overlay = await handleOpenOverlayMessage(
      { type: 'SIMULATOR_OPEN_OVERLAY', url: 'https://example.com/tools', tabId: 7 },
      {},
    )
    expect(overlay).toEqual({ opened: 'overlay' })
    expect(chrome.tabs.create).not.toHaveBeenCalled()

    const fallback = await handleOpenOverlayMessage(
      { type: 'SIMULATOR_OPEN_OVERLAY', url: 'chrome://extensions', tabId: 8 },
      { tab: { id: 8, url: 'chrome://extensions' } as chrome.tabs.Tab },
    )
    expect(fallback).toMatchObject({ opened: 'tab', reason: 'restricted' })

    vi.mocked(chrome.tabs.create).mockClear()
    const command = await openSimulatorForTab({ id: 9, url: 'https://example.com/' } as chrome.tabs.Tab, {
      url: 'https://other.example/',
    })
    expect(command).toMatchObject({ opened: 'tab', reason: 'no-matching-tab' })
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: expect.stringContaining('simulator.html') })
  })

  it('falls back to the mobile-simulator page on Firefox', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    const runtime = chrome as typeof chrome & { sidebarAction?: object }
    runtime.sidebarAction = {}
    try {
      const result = await openSimulatorForTab(
        { id: 12, url: 'https://example.com/tools' } as chrome.tabs.Tab,
        { url: 'https://example.com/tools', replace: true },
      )
      expect(result).toMatchObject({ opened: 'tab', reason: 'firefox' })
      expect(chrome.tabs.create).toHaveBeenCalledWith({ url: expect.stringContaining('simulator.html') })
    } finally {
      delete runtime.sidebarAction
    }
  })

  it('clears overlay framing when the in-page host closes', async () => {
    const closed = await handleOverlayAction(
      { type: 'SIMULATOR_OVERLAY_ACTION', action: 'closed' },
      { tab: { id: 3, url: 'https://example.com/' } as chrome.tabs.Tab },
    )
    expect(closed).toEqual({ ok: true })
  })

  it('returns device-frame popups to the simulator iframe', async () => {
    await markOverlaySession(7, { previewUrl: 'https://example.com/' })
    await keepSimulatorPopupInFrame({
      tabId: 99,
      sourceTabId: 7,
      sourceFrameId: 3,
      url: 'https://example.com/pricing',
    } as chrome.webNavigation.WebNavigationSourceCallbackDetails)
    expect(chrome.tabs.remove).toHaveBeenCalledWith(99)
    expect(chrome.scripting.executeScript).toHaveBeenCalledWith(
      expect.objectContaining({
        target: { tabId: 7, frameIds: [3] },
        args: ['https://example.com/pricing'],
      }),
    )

    vi.mocked(chrome.tabs.remove).mockClear()
    await keepSimulatorPopupInFrame({
      tabId: 100,
      sourceTabId: 7,
      sourceFrameId: 0,
      url: 'https://example.com/other',
    } as chrome.webNavigation.WebNavigationSourceCallbackDetails)
    expect(chrome.tabs.remove).not.toHaveBeenCalled()
  })

  it('keeps device clicks and popups inside the mobile-simulator UI', () => {
    const identity = readFileSync(resolve('src/simulator-host/content/msim-identity-entry.ts'), 'utf8')
    const keep = readFileSync(resolve('src/simulator-host/content/keepInDeviceFrame.ts'), 'utf8')
    const overlay = readFileSync(resolve('src/tools/design/responsive-viewer/openOverlay.ts'), 'utf8')
    const studio = readFileSync(resolve('src/tools/design/responsive-viewer/studioUrl.ts'), 'utf8')
    expect(identity).toMatch(/installKeepInDeviceFrame/)
    expect(keep).toMatch(/window\.open/)
    expect(keep).toMatch(/auxclick/)
    expect(overlay).toMatch(/getActiveWebTab/)
    expect(studio).toContain('SIMULATOR_OPEN_OVERLAY')
    expect(studio).not.toMatch(/chrome\.tabs\.create/)
  })

  it('reloads the device iframe instead of the host tab', () => {
    const hotkey = readFileSync(resolve('src/simulator-host/reloadHotkey.ts'), 'utf8')
    const host = readFileSync(resolve('src/simulator-host/overrides/inline/full-host.tsx'), 'utf8')
    const identity = readFileSync(resolve('src/simulator-host/content/msim-identity-entry.ts'), 'utf8')
    expect(hotkey).toMatch(/key === 'F5'/)
    expect(host).toMatch(/onHostReloadHotkey/)
    expect(host).toMatch(/reloadDeviceIframes/)
    expect(identity).toMatch(/location\.reload\(\)/)
    expect(identity).toMatch(/consumeReloadHotkey/)
  })

  it('does not use the browser fullscreen API for simulator full view', () => {
    const studio = readFileSync(resolve('src/tools/design/responsive-viewer/Studio.tsx'), 'utf8')
    const host = readFileSync(resolve('src/simulator-host/overrides/inline/full-host.tsx'), 'utf8')
    const service = readFileSync(resolve('src/chrome/background/responsiveViewer/overlayService.ts'), 'utf8')
    expect(studio).not.toMatch(/requestFullscreen/)
    expect(studio).toMatch(/hideChrome: true/)
    expect(host).not.toMatch(/requestFullscreen/)
    expect(service).not.toMatch(/requestFullscreen/)
  })

  it('keeps the device catalog out of the service worker static overlay registrar', () => {
    const menus = readFileSync(resolve('src/chrome/background/responsiveViewer/menus.ts'), 'utf8')
    const messages = readFileSync(resolve('src/chrome/background/responsiveViewer/messages.ts'), 'utf8')
    const index = readFileSync(resolve('src/chrome/background/index.ts'), 'utf8')
    expect(messages).toMatch(/from ['"]\.\/openSimulator['"]/)
    expect(messages).toMatch(/from ['"]\.\/overlayService['"]/)
    expect(messages).not.toMatch(/import\(/)
    expect(menus).not.toMatch(/overlayService/)
    expect(index).not.toMatch(/responsive-viewer\/(devices|catalog|overlay)/)
    expect(index).toContain('registerSimulatorOverlayMessages')
    expect(index).toContain('registerMsimRuntime')
    expect(index).toContain('registerSimulatorPopupGuard')
    const open = readFileSync(resolve('src/chrome/background/responsiveViewer/openSimulator.ts'), 'utf8')
    const persist = readFileSync(resolve('src/chrome/background/responsiveViewer/overlayPersist.ts'), 'utf8')
    const runtime = readFileSync(resolve('src/chrome/background/responsiveViewer/msimRuntime.ts'), 'utf8')
    expect(open).not.toMatch(/import\(/)
    expect(persist).not.toMatch(/import\(/)
    expect(runtime).not.toMatch(/import\(/)
    expect(runtime).toMatch(/from ['"]\.\/msimDispatch['"]/)
    const tool = readFileSync(resolve('src/tools/design/responsive-viewer/Tool.tsx'), 'utf8')
    expect(tool).toContain('openSimulatorOverlayFromUi')
    expect(tool).not.toContain('openSimulatorStudio')
    expect(tool).not.toContain('<SimulatorStudio')
    const page = readFileSync(resolve('src/chrome/background/responsiveViewer/simulatorPage.ts'), 'utf8')
    expect(page).toMatch(/simulator\.html/)
    expect(page).not.toMatch(/import\(/)
  })
})
