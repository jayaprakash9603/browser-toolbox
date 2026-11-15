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
  overlayFitScale,
  overlayOuterSize,
  overlayPickerWidth,
  overlayStageBox,
  SIM_RAIL_GAP,
  SIM_RAIL_PX,
} from '@/chrome/background/responsiveViewer/overlayFit'
import { overlayIframeLayoutSize, overlayPreviewChrome } from '@/chrome/background/responsiveViewer/overlayViewport'
import {
  canOverlaySimulatorOnTab,
  handleOverlayAction,
  mountSimulatorOverlay,
  SIMULATOR_OVERLAY_ID,
  type SimulatorOverlayConfig,
} from '@/chrome/background/responsiveViewer/overlay'
import { sessionPreviewUrl } from '@/chrome/background/responsiveViewer/overlayPersist'
import { handleOpenOverlayMessage } from '@/chrome/background/responsiveViewer/openSimulator'
import { CHASSIS } from '@/tools/design/responsive-viewer/chassis'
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
import { mockupFor, mockupOuterSize, mockupSrc, mockupThumbUrl, orientedMockupInsets } from '@/tools/design/responsive-viewer/mockups'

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

  it('upsizes the on-page phone to fill the stage instead of capping at 1x', () => {
    const outer = overlayOuterSize({ width: 402, height: 874 }, null)
    const desktop = overlayStageBox({ width: 1920, height: 1080 })
    expect(overlayFitScale(outer, desktop)).toBeGreaterThan(1)
    const laptop = overlayStageBox({ width: 1366, height: 768 })
    const fitted = overlayFitScale(outer, laptop)
    expect(fitted * outer.height).toBeGreaterThan(laptop.maxH - 1)
    expect(fitted * outer.height).toBeLessThanOrEqual(laptop.maxH)
    expect(overlayPickerWidth(1920)).toBeGreaterThanOrEqual(400)
    expect(desktop.paddingRight).toBe(SIM_RAIL_PX + SIM_RAIL_GAP)
    expect(overlayStageBox({ width: 1920, height: 1080 }).maxW).toBe(desktop.maxW)
    const split = overlayStageBox({ width: 1920, height: 1080 }, { panes: 2 })
    expect(split.maxW).toBeLessThan(desktop.maxW)
    expect(split.maxW * 2).toBeLessThanOrEqual(desktop.maxW + 24)
  })

  it('keeps full device viewport and paints the status strip on mockups when enabled', () => {
    const mockupChrome = overlayPreviewChrome({
      hasMockup: true,
      rotated: false,
      showStatusBar: true,
      statusBar: 'ios',
      showSafari: true,
    })
    expect(mockupChrome.decorStatus).toBe(true)
    expect(mockupChrome.showSafari).toBe(true)
    expect(overlayIframeLayoutSize({ width: 402, height: 874 })).toEqual({ width: 402, height: 874 })
    const cssChrome = overlayPreviewChrome({
      hasMockup: false,
      rotated: false,
      showStatusBar: true,
      statusBar: 'ios',
      showSafari: false,
    })
    expect(cssChrome.decorStatus).toBe(true)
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
    document.getElementById(SIMULATOR_OVERLAY_ID)?.remove()
    document.documentElement.style.overflow = ''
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

  it('mounts a white on-page overlay using the device chassis color', () => {
    const config = overlayFixture()
    expect(mountSimulatorOverlay(config)).toBe(true)
    const host = document.getElementById(SIMULATOR_OVERLAY_ID)
    expect(host).toBeTruthy()
    const root = host?.shadowRoot?.querySelector('.root') as HTMLElement
    expect(root.style.getPropertyValue('--tbx-fill')).toBe(config.finish.fill)
    expect(host?.shadowRoot?.querySelector('iframe')?.src).toContain('https://example.com/tools')
    expect(host?.shadowRoot?.querySelector('[data-preview-loading]')).toBeTruthy()
    expect(root.classList.contains('drawer-open')).toBe(false)
    expect(host?.shadowRoot?.querySelector('[data-panel="devices"]')?.classList.contains('open')).toBe(false)
    const mockup = host?.shadowRoot?.querySelector('.mockup-img') as HTMLImageElement
    expect(mockup?.hidden).toBe(false)
    expect(mockup?.getAttribute('src')).toContain('iphone-16-pro.webp')
    expect(root.classList.contains('has-mockup')).toBe(true)
    const actions = host?.shadowRoot?.querySelector('.actions') as HTMLElement
    expect(actions.parentElement).toBe(root)
    expect(host?.shadowRoot?.querySelector('.sim-pane .actions')).toBeNull()
    expect(host?.shadowRoot?.querySelectorAll('.actions')).toHaveLength(1)
    const acts = [...(host?.shadowRoot?.querySelectorAll('.actions [data-act]') ?? [])].map((el) =>
      el.getAttribute('data-act'),
    )
    expect(acts).toEqual(
      expect.arrayContaining([
        'devices',
        'rotate',
        'reload',
        'screenshot',
        'record',
        'compare',
        'settings',
        'help',
        'expand',
      ]),
    )
    expect(acts.indexOf('settings')).toBeGreaterThan(acts.indexOf('devices'))
    expect(acts.indexOf('settings')).toBeLessThan(acts.indexOf('rotate'))
    const devicesPanel = host?.shadowRoot?.querySelector('[data-panel="devices"]')
    expect(devicesPanel).toBeTruthy()
    expect(host?.shadowRoot?.querySelector('.stage')?.contains(devicesPanel ?? null)).toBe(false)
    expect(devicesPanel?.querySelector('[data-kind-tabs]')).toBeTruthy()
    expect(devicesPanel?.querySelector('.device-sidebar')).toBeTruthy()
    expect(devicesPanel?.querySelector('[data-current-device-name]')?.textContent).toContain(config.label)
    expect(devicesPanel?.classList.contains('device-picker')).toBe(true)
    expect(host?.shadowRoot?.querySelector('[data-panel="settings"]')?.classList.contains('rail-popover')).toBe(true)
    expect(host?.shadowRoot?.querySelector('[data-panel="shot-menu"] .menu-option')).toBeTruthy()
    expect(host?.shadowRoot?.querySelector('[data-panel="settings"]')).toBeTruthy()
    expect(host?.shadowRoot?.querySelector('[data-set="mobile-ua"]')).toBeTruthy()
    const settingsBtn = host?.shadowRoot?.querySelector('[data-act="settings"]') as HTMLElement
    expect(settingsBtn?.querySelector('svg')).toBeTruthy()
    expect(root.classList.contains('theme-classic')).toBe(true)
    const inner = host?.shadowRoot?.querySelector('.phone-inner') as HTMLElement
    expect(inner.style.transform).toMatch(/scale\(/)
    const wrap = host?.shadowRoot?.querySelector('.phone-wrap') as HTMLElement
    expect(Number.parseInt(wrap.style.height, 10)).toBeGreaterThan(500)
    const screen = host?.shadowRoot?.querySelector('.screen') as HTMLElement
    expect(screen.style.height).toMatch(/%/)
    expect(host?.shadowRoot?.querySelector('.viewport')).toBeTruthy()
    const status = host?.shadowRoot?.querySelector('.status') as HTMLElement
    expect(getComputedStyle(status).display).not.toBe('none')
    expect(root.classList.contains('has-mockup')).toBe(true)
    const iframe = host?.shadowRoot?.querySelector('iframe') as HTMLIFrameElement
    expect(Number(iframe.getAttribute('height'))).toBe(874)
    mountSimulatorOverlay(config)
    expect(document.getElementById(SIMULATOR_OVERLAY_ID)).toBeNull()
  })

  it('keeps the live iframe at the device viewport and scales the frame to the stage', () => {
    const widthDesc = Object.getOwnPropertyDescriptor(window, 'innerWidth')
    const heightDesc = Object.getOwnPropertyDescriptor(window, 'innerHeight')
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1920 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1080 })
    const config = overlayFixture()
    try {
      expect(mountSimulatorOverlay(config)).toBe(true)
      const shadow = document.getElementById(SIMULATOR_OVERLAY_ID)?.shadowRoot
      const inner = shadow?.querySelector('.phone-inner') as HTMLElement
      const scale = Number(/scale\(([^)]+)\)/.exec(inner.style.transform)?.[1])
      expect(scale).toBeGreaterThan(0.5)
      expect(scale).toBeLessThan(2.5)
      const wrap = shadow?.querySelector('.phone-wrap') as HTMLElement
      const wrapH = wrap.style.height
      const innerTransform = inner.style.transform
      expect(Number.parseInt(wrapH, 10)).toBeGreaterThan(900)
      const devicesBtn = shadow?.querySelector('[data-act="devices"]') as HTMLButtonElement
      devicesBtn.click()
      const panel = shadow?.querySelector('[data-panel="devices"]') as HTMLElement
      expect(panel.classList.contains('open')).toBe(true)
      expect(wrap.style.height).toBe(wrapH)
      expect(inner.style.transform).toBe(innerTransform)
      expect(getComputedStyle(panel).zIndex).toBe('12')
      expect(Number.parseInt(panel.style.height, 10)).toBeGreaterThan(700)
      expect(Number.parseInt(panel.style.width, 10)).toBeGreaterThan(300)
    } finally {
      if (widthDesc) Object.defineProperty(window, 'innerWidth', widthDesc)
      if (heightDesc) Object.defineProperty(window, 'innerHeight', heightDesc)
      mountSimulatorOverlay(config)
    }
  })

  it('reloads only the device iframe from the rail control', () => {
    const config = overlayFixture()
    expect(mountSimulatorOverlay(config)).toBe(true)
    const host = document.getElementById(SIMULATOR_OVERLAY_ID)
    const iframe = host?.shadowRoot?.querySelector('iframe') as HTMLIFrameElement
    const reload = vi.fn()
    Object.defineProperty(iframe, 'contentWindow', {
      configurable: true,
      value: { location: { reload, href: config.url } },
    })
    host?.shadowRoot?.querySelector('[data-act="reload"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(reload).toHaveBeenCalledTimes(1)
    mountSimulatorOverlay(config)
  })

  it('toggles screenshot, record, and settings popovers on a second rail click', () => {
    const config = overlayFixture()
    expect(mountSimulatorOverlay(config)).toBe(true)
    const shadow = document.getElementById(SIMULATOR_OVERLAY_ID)?.shadowRoot
    const shotBtn = shadow?.querySelector('[data-act="screenshot"]') as HTMLButtonElement
    const recordBtn = shadow?.querySelector('[data-act="record"]') as HTMLButtonElement
    const compareBtn = shadow?.querySelector('[data-act="compare"]') as HTMLButtonElement
    const settingsBtn = shadow?.querySelector('[data-act="settings"]') as HTMLButtonElement
    const shotPanel = shadow?.querySelector('[data-panel="shot-menu"]') as HTMLElement
    const recordPanel = shadow?.querySelector('[data-panel="record-menu"]') as HTMLElement
    const comparePanel = shadow?.querySelector('[data-panel="compare-menu"]') as HTMLElement
    const settingsPanel = shadow?.querySelector('[data-panel="settings"]') as HTMLElement

    shotBtn.click()
    expect(shotPanel.classList.contains('open')).toBe(true)
    expect(shotBtn.getAttribute('aria-pressed')).toBe('true')
    shotBtn.click()
    expect(shotPanel.classList.contains('open')).toBe(false)
    expect(shotBtn.getAttribute('aria-pressed')).toBe('false')
    shotBtn.click()
    expect(shotPanel.classList.contains('open')).toBe(true)
    shotBtn.click()
    expect(shotPanel.classList.contains('open')).toBe(false)

    recordBtn.click()
    expect(recordPanel.classList.contains('open')).toBe(true)
    expect(recordBtn.getAttribute('aria-pressed')).toBe('true')
    recordBtn.click()
    expect(recordPanel.classList.contains('open')).toBe(false)
    expect(recordBtn.getAttribute('aria-pressed')).toBe('false')
    recordBtn.click()
    expect(recordPanel.classList.contains('open')).toBe(true)
    recordBtn.click()
    expect(recordPanel.classList.contains('open')).toBe(false)

    compareBtn.click()
    expect(comparePanel.classList.contains('open')).toBe(true)
    compareBtn.click()
    expect(comparePanel.classList.contains('open')).toBe(false)

    settingsBtn.click()
    expect(settingsPanel.classList.contains('open')).toBe(true)
    settingsBtn.click()
    expect(settingsPanel.classList.contains('open')).toBe(false)
    mountSimulatorOverlay(config)
  })

  it('opens the settings sheet from the pinned gear control', () => {
    const config = overlayFixture()
    expect(mountSimulatorOverlay(config)).toBe(true)
    const shadow = document.getElementById(SIMULATOR_OVERLAY_ID)?.shadowRoot
    const settingsBtn = shadow?.querySelector('[data-act="settings"]') as HTMLButtonElement
    expect(settingsBtn?.closest('.actions-primary')).toBeTruthy()
    settingsBtn?.click()
    const panel = shadow?.querySelector('[data-panel="settings"]') as HTMLElement
    expect(panel?.classList.contains('open')).toBe(true)
    expect(panel?.querySelector('.setting-list')).toBeTruthy()
    expect(settingsBtn.getAttribute('aria-pressed')).toBe('true')
    mountSimulatorOverlay(config)
  })

  it('switches the overlay canvas between light and dark from configuration', () => {
    const config = overlayFixture()
    expect(mountSimulatorOverlay(config)).toBe(true)
    const shadow = document.getElementById(SIMULATOR_OVERLAY_ID)?.shadowRoot
    const root = shadow?.querySelector('.root') as HTMLElement
    ;(shadow?.querySelector('[data-act="settings"]') as HTMLButtonElement).click()
    const light = shadow?.querySelector('[data-theme="classic"]') as HTMLButtonElement
    const dark = shadow?.querySelector('[data-theme="dark"]') as HTMLButtonElement
    expect(light).toBeTruthy()
    expect(dark).toBeTruthy()
    expect(light.getAttribute('aria-pressed')).toBe('true')
    expect(root.classList.contains('theme-classic')).toBe(true)
    dark.click()
    expect(root.classList.contains('theme-dark')).toBe(true)
    expect(root.classList.contains('theme-classic')).toBe(false)
    expect(dark.getAttribute('aria-pressed')).toBe('true')
    expect(light.getAttribute('aria-pressed')).toBe('false')
    light.click()
    expect(root.classList.contains('theme-classic')).toBe(true)
    expect(root.classList.contains('theme-dark')).toBe(false)
    mountSimulatorOverlay(config)
  })

  it('styles screenshot menu options for dark canvas theme', () => {
    const config = overlayFixture()
    expect(
      mountSimulatorOverlay({
        ...config,
        ui: { ...config.ui, theme: 'dark' },
      }),
    ).toBe(true)
    const shadow = document.getElementById(SIMULATOR_OVERLAY_ID)?.shadowRoot
    const root = shadow?.querySelector('.root') as HTMLElement
    expect(root?.classList.contains('theme-dark')).toBe(true)
    const optionTitle = shadow?.querySelector('[data-panel="shot-menu"] .menu-option-title') as HTMLElement
    expect(optionTitle?.textContent).toContain('Capture with the device')
    expect(getComputedStyle(optionTitle).fontWeight).toBe('700')
    const css = shadow?.querySelector('style')?.textContent ?? ''
    expect(css).toContain('.root.theme-dark .device-current')
    expect(css).toContain('scrollbar-color: var(--tbx-scroll-thumb)')
    expect(css).toContain('.root.theme-dark .device-name { color: #e2e8f0; }')
    mountSimulatorOverlay(config)
    expect(document.getElementById(SIMULATOR_OVERLAY_ID)).toBeNull()
  })

  it('updates the overlay in place when replace is set', () => {
    const config = overlayFixture()
    expect(mountSimulatorOverlay(config)).toBe(true)
    const host = document.getElementById(SIMULATOR_OVERLAY_ID)
    const pixel = mockupFor('pixel')
    expect(pixel).toBeTruthy()
    expect(
      mountSimulatorOverlay({
        ...config,
        replace: true,
        deviceId: 'pixel',
        label: 'Pixel 8',
        mockupUrl: mockupSrc(pixel!),
        mockupInsets: pixel ?? undefined,
        width: 412,
        height: 915,
        showSafari: false,
      }),
    ).toBe(true)
    expect(document.getElementById(SIMULATOR_OVERLAY_ID)).toBe(host)
    expect(host?.shadowRoot?.querySelector('.root')?.getAttribute('aria-label')).toBe('Pixel 8 mobile simulator')
    expect((host?.shadowRoot?.querySelector('.mockup-img') as HTMLImageElement | null)?.getAttribute('src')).toContain(
      'pixel-8.webp',
    )
  })

  it('splits the overlay into two matching device panes for compare', () => {
    const config = overlayFixture()
    expect(mountSimulatorOverlay(config)).toBe(true)
    const shadow = document.getElementById(SIMULATOR_OVERLAY_ID)?.shadowRoot
    expect(shadow?.querySelectorAll('.sim-pane')).toHaveLength(2)
    expect(shadow?.querySelectorAll('.actions')).toHaveLength(1)
    expect((shadow?.querySelector('[data-pane="1"]') as HTMLElement).hidden).toBe(true)
    expect(shadow?.querySelector('.root')?.classList.contains('is-split')).toBe(false)
    ;(shadow?.querySelector('[data-act="compare"]') as HTMLButtonElement).click()
    const comparePanel = shadow?.querySelector('[data-panel="compare-menu"]') as HTMLElement
    expect(comparePanel.classList.contains('open')).toBe(true)
    expect(comparePanel.querySelector('.popover-head h2')?.textContent).toBe('Compare devices')
    const compareHeadIcon = comparePanel.querySelector('.popover-head svg')
    expect(compareHeadIcon?.getAttribute('width')).toBe('20')
    expect(compareHeadIcon?.getAttribute('height')).toBe('20')
    expect(comparePanel.querySelectorAll('[data-compare]')).toHaveLength(2)
    expect(comparePanel.querySelector('[data-compare="split"] .menu-option-title')?.textContent).toBe('Split this tab')
    expect(comparePanel.querySelector('[data-compare="studio"] .menu-option-title')?.textContent).toBe(
      'Open studio comparison',
    )
    ;(shadow?.querySelector('[data-compare="split"]') as HTMLButtonElement).click()
    const root = shadow?.querySelector('.root') as HTMLElement
    expect(root.classList.contains('is-split')).toBe(true)
    expect((shadow?.querySelector('[data-pane="1"]') as HTMLElement).hidden).toBe(false)
    expect(shadow?.querySelectorAll('iframe')).toHaveLength(2)
    expect(shadow?.querySelector('.root > .actions')).toBeTruthy()
    expect(shadow?.querySelector('.sim-pane .actions')).toBeNull()
    expect(shadow?.querySelector('[data-current-device-side]')?.textContent).toBe('Right device')
    expect(shadow?.querySelector('[data-act="compare"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(shadow?.querySelector('[data-panel="devices"]')?.classList.contains('open')).toBe(true)
    expect(shadow?.querySelector('[data-device-panel-title]')?.textContent).toBe('Choose device for this side')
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

  it('injects the overlay from the context menu instead of opening a studio tab', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    vi.mocked(chrome.scripting.executeScript).mockImplementation(async (injection) => {
      const run = injection as {
        files?: string[]
        func?: ((config: SimulatorOverlayConfig) => boolean) | ((key: string, config: SimulatorOverlayConfig) => boolean)
        args?: [SimulatorOverlayConfig] | [string, SimulatorOverlayConfig]
      }
      if (run.files?.length) return [] as unknown as chrome.scripting.InjectionResult[]
      if (run.func && run.args) {
        const cfg = typeof run.args[0] === 'string' ? run.args[1] : run.args[0]
        const result = cfg ? mountSimulatorOverlay(cfg) : false
        return [{ result }] as unknown as chrome.scripting.InjectionResult[]
      }
      if (run.func) {
        return [{ result: Boolean(document.getElementById(SIMULATOR_OVERLAY_ID)) }] as unknown as chrome.scripting.InjectionResult[]
      }
      return [{ result: false }] as unknown as chrome.scripting.InjectionResult[]
    })
    await handleSimulatorMenuClick(
      SIMULATOR_PARENT_ID,
      { menuItemId: SIMULATOR_PARENT_ID } as chrome.contextMenus.OnClickData,
      { id: 7, url: 'https://example.com/tools' } as chrome.tabs.Tab,
    )
    expect(chrome.scripting.executeScript).toHaveBeenCalled()
    expect(chrome.tabs.create).not.toHaveBeenCalled()
    expect(document.getElementById(SIMULATOR_OVERLAY_ID)).toBeTruthy()
    const mountCall = vi.mocked(chrome.scripting.executeScript).mock.calls.find((call) => {
      const run = call[0] as { func?: unknown; args?: unknown[] }
      return Boolean(run.func && run.args && typeof run.args[0] === 'string')
    })?.[0] as { args?: [string, SimulatorOverlayConfig] }
    expect(mountCall?.args?.[1].deviceId).toBe('iphone-16-pro')
    expect(mountCall?.args?.[1].mockupUrl).toContain('simulator/frames/iphone-16-pro.webp')
  })

  it('falls back to a studio tab on restricted pages', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    await handleSimulatorMenuClick(
      SIMULATOR_PARENT_ID,
      { menuItemId: SIMULATOR_PARENT_ID } as chrome.contextMenus.OnClickData,
      { id: 8, url: 'chrome://extensions' } as chrome.tabs.Tab,
    )
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: expect.stringContaining('studio=1') })
  })

  it('opens studio when overlay inject fails', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    vi.mocked(chrome.scripting.executeScript).mockRejectedValueOnce(new Error('Cannot access contents on the page'))
    const result = await openSimulatorForTab(
      { id: 11, url: 'https://example.com/tools' } as chrome.tabs.Tab,
      { url: 'https://example.com/tools', replace: true },
    )
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: expect.stringContaining('studio=1') })
    expect(result).toMatchObject({ opened: 'studio', reason: 'inject-failed' })
  })

  it('opens the overlay from Compact Viewer messages and reports fallback reasons', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    vi.mocked(chrome.scripting.executeScript).mockImplementation(async (injection) => {
      const run = injection as {
        files?: string[]
        func?: ((config: SimulatorOverlayConfig) => boolean) | ((key: string, config: SimulatorOverlayConfig) => boolean)
        args?: [SimulatorOverlayConfig] | [string, SimulatorOverlayConfig]
      }
      if (run.files?.length) return [] as unknown as chrome.scripting.InjectionResult[]
      if (run.func && run.args) {
        const cfg = typeof run.args[0] === 'string' ? run.args[1] : run.args[0]
        const result = cfg ? mountSimulatorOverlay(cfg) : false
        return [{ result }] as unknown as chrome.scripting.InjectionResult[]
      }
      if (run.func) {
        return [{ result: Boolean(document.getElementById(SIMULATOR_OVERLAY_ID)) }] as unknown as chrome.scripting.InjectionResult[]
      }
      return [{ result: false }] as unknown as chrome.scripting.InjectionResult[]
    })
    const overlay = await handleOpenOverlayMessage(
      { type: 'SIMULATOR_OPEN_OVERLAY', url: 'https://example.com/tools', tabId: 7 },
      {},
    )
    expect(overlay).toEqual({ opened: 'overlay' })
    expect(chrome.tabs.create).not.toHaveBeenCalled()

    const studio = await handleOpenOverlayMessage(
      { type: 'SIMULATOR_OPEN_OVERLAY', url: 'chrome://extensions', tabId: 8 },
      { tab: { id: 8, url: 'chrome://extensions' } as chrome.tabs.Tab },
    )
    expect(studio).toMatchObject({ opened: 'studio', reason: 'restricted' })

    vi.mocked(chrome.tabs.create).mockClear()
    const command = await openSimulatorForTab({ id: 9, url: 'https://example.com/' } as chrome.tabs.Tab, {
      url: 'https://other.example/',
    })
    expect(command).toMatchObject({ opened: 'studio', reason: 'cross-origin' })
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: expect.stringContaining('studio=1') })
  })

  it('lists catalog devices and opens comparison studio from overlay actions', async () => {
    vi.mocked(chrome.tabs.create).mockClear()
    const list = (await handleOverlayAction({ type: 'SIMULATOR_OVERLAY_ACTION', action: 'listDevices' }, {})) as {
      devices: { id: string }[]
      current: string
    }
    expect(list.devices.some((device) => device.id === 'iphone-16-pro')).toBe(true)
    expect(list.current).toBe('iphone-16-pro')

    const settings = (await handleOverlayAction(
      { type: 'SIMULATOR_OVERLAY_ACTION', action: 'getSettings' },
      {},
    )) as { ok: boolean; theme: string; showStatusBar: boolean }
    expect(settings.ok).toBe(true)
    expect(settings.theme).toBe('classic')
    expect(settings.showStatusBar).toBe(true)

  const patched = (await handleOverlayAction(
      {
        type: 'SIMULATOR_OVERLAY_ACTION',
        action: 'patchSettings',
        patch: { theme: 'dark', showNavBar: false },
      },
      { tab: { id: 3, url: 'https://example.com/' } as chrome.tabs.Tab },
    )) as { ok: boolean; theme: string; showNavBar: boolean }
    expect(patched.theme).toBe('dark')
    expect(patched.showNavBar).toBe(false)

    await handleOverlayAction(
      {
        type: 'SIMULATOR_OVERLAY_ACTION',
        action: 'compare',
        url: 'https://example.com/tools',
        deviceId: 'iphone-16-pro',
      },
      {},
    )
    expect(chrome.tabs.create).toHaveBeenCalledWith({
      url: expect.stringMatching(/studio=1.*layout=grid/),
    })
  })

  it('does not use the browser fullscreen API for simulator full view', () => {
    const studio = readFileSync(resolve('src/tools/design/responsive-viewer/Studio.tsx'), 'utf8')
    const mount = readFileSync(resolve('src/chrome/background/responsiveViewer/overlayMount.ts'), 'utf8')
    const service = readFileSync(resolve('src/chrome/background/responsiveViewer/overlayService.ts'), 'utf8')
    expect(studio).not.toMatch(/requestFullscreen/)
    expect(studio).toMatch(/hideChrome: true/)
    expect(mount).toMatch(/document\.exitFullscreen/)
    expect(mount).toMatch(/document\.fullscreenElement/)
    expect(service).toMatch(/dismissExclusiveFullscreen/)
    expect(service).toMatch(/exitFullscreen/)
  })

  it('offers device-frame recording from the overlay record menu', () => {
    const mount = readFileSync(resolve('src/chrome/background/responsiveViewer/overlayMount.ts'), 'utf8')
    const service = readFileSync(resolve('src/chrome/background/responsiveViewer/overlayService.ts'), 'utf8')
    expect(mount).toContain('data-record="device"')
    expect(mount).toContain('Record this device')
    expect(mount).toContain("captureMode: kind === 'device' ? 'simulator' : 'viewport'")
    expect(service).toContain("message.captureMode === 'simulator' ? 'simulator' : 'viewport'")
    expect(service).toContain('cropFromViewportRect')
    expect(service).toContain('exact: true')
  })

  it('keeps the device catalog out of the service worker static overlay registrar', () => {
    const menus = readFileSync(resolve('src/chrome/background/responsiveViewer/menus.ts'), 'utf8')
    const messages = readFileSync(resolve('src/chrome/background/responsiveViewer/messages.ts'), 'utf8')
    const index = readFileSync(resolve('src/chrome/background/index.ts'), 'utf8')
    expect(messages).toMatch(/from ['"]\.\/openSimulator['"]/)
    expect(messages).toMatch(/from ['"]\.\/overlayService['"]/)
    expect(messages).not.toMatch(/await import\(/)
    expect(menus).not.toMatch(/from ['"]\.\/overlayService['"]/)
    expect(menus).not.toMatch(/await import\(/)
    expect(index).not.toMatch(/responsive-viewer\/(devices|catalog|overlay)/)
    expect(index).toContain('registerSimulatorOverlayMessages')
    const tool = readFileSync(resolve('src/tools/design/responsive-viewer/Tool.tsx'), 'utf8')
    expect(tool).toContain('openSimulatorOverlayFromUi')
    expect(tool).not.toContain('openSimulatorStudio')
  })
})

function overlayFixture(): SimulatorOverlayConfig {
  return {
    url: 'https://example.com/tools',
    label: 'iPhone 16 Pro',
    deviceId: 'iphone-16-pro',
    width: 402,
    height: 874,
    color: 'titanium',
    finish: { fill: CHASSIS.titanium.fill, ring: CHASSIS.titanium.ring, button: CHASSIS.titanium.button },
    notch: 'island',
    navBar: 'home-indicator',
    statusBar: 'ios',
    frameStyle: 'iphone',
    showSafari: true,
    ui: {
      theme: 'classic',
      showStatusBar: true,
      showNavBar: true,
      mobileUa: false,
      unblock: true,
    },
    hostname: 'example.com',
    studioUrl: 'index.html#/tools/design/responsive-viewer?studio=1',
    mockupUrl: mockupSrc(mockupFor('iphone-16-pro')!),
    mockupInsets: mockupFor('iphone-16-pro') ?? undefined,
  }
}
