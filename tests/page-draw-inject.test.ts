import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildPageDrawMenus, isPageDrawMenuItem, PAGE_DRAW_MENU_ID } from '@/chrome/background/pageDraw/menus'

const PAGE_DRAW_JS = resolve(process.cwd(), 'public/inject/page-draw.js')
const source = readFileSync(PAGE_DRAW_JS, 'utf8')

function isOpaqueWhite(value: string | undefined) {
  return Boolean(value && /^(#fff(?:fff)?|rgb\(\s*255,\s*255,\s*255\s*\))$/i.test(value))
}

function runInject(opts: Record<string, unknown>) {
  const sendMessage = vi.fn(() => Promise.resolve({ ok: true }))
  vi.stubGlobal('chrome', { runtime: { sendMessage } })
  ;(window as Window & { __TBX_PAGE_DRAW__?: unknown }).__TBX_PAGE_DRAW__ = {
    text: { resume: 'Resume drawing', close: 'Close', drawing: 'Draw on this page' },
    ...opts,
  }
  window.eval(source)
  return sendMessage
}

afterEach(() => {
  document.getElementById('one-panel-page-draw-host')?.remove()
  document.getElementById('one-panel-page-draw-cover-style')?.remove()
  document.documentElement.classList.remove('one-panel-page-draw-cover')
  Reflect.deleteProperty(window, '__TBX_PAGE_DRAW__')
  vi.unstubAllGlobals()
})

describe('page draw overlay inject', () => {
  it('covers the page with an opaque drawing canvas by default', () => {
    runInject({ enabled: true, src: 'page-draw.html?pageKey=https%3A%2F%2Fexample.com%2F' })
    const host = document.getElementById('one-panel-page-draw-host')
    expect(host).toBeTruthy()
    const wrap = host?.shadowRoot?.querySelector('[data-see-through]') as HTMLElement | null
    const iframe = host?.shadowRoot?.querySelector('iframe')
    expect(iframe?.getAttribute('src')).toBe('page-draw.html?pageKey=https%3A%2F%2Fexample.com%2F')
    expect(iframe?.getAttribute('allowtransparency')).toBe('true')
    expect(wrap?.getAttribute('data-see-through')).toBe('false')
    expect(isOpaqueWhite(iframe?.style.background)).toBe(true)
    expect(host?.style.width).toBe('100vw')
    expect(host?.style.height).toMatch(/100(d?vh)/)
    expect(document.documentElement.classList.contains('one-panel-page-draw-cover')).toBe(true)
    expect(document.getElementById('one-panel-page-draw-cover-style')).toBeTruthy()
  })

  it('hides the page scrollbar while the opaque canvas covers the tab', () => {
    runInject({ enabled: true, src: 'page-draw.html' })
    expect(document.documentElement.classList.contains('one-panel-page-draw-cover')).toBe(true)
    const coverCss = document.getElementById('one-panel-page-draw-cover-style')?.textContent ?? ''
    expect(coverCss).toContain('overflow:hidden!important')
    expect(coverCss).toContain('::-webkit-scrollbar')
    expect(source).toContain('width:100vw')
    expect(source).toContain('one-panel-page-draw-cover')

    const host = document.getElementById('one-panel-page-draw-host')
    const iframe = host?.shadowRoot?.querySelector('iframe')
    const seeThrough = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'seeThrough', on: true },
    })
    Object.defineProperty(seeThrough, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(seeThrough)
    expect(document.documentElement.classList.contains('one-panel-page-draw-cover')).toBe(false)

    const cover = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'seeThrough', on: false },
    })
    Object.defineProperty(cover, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(cover)
    expect(document.documentElement.classList.contains('one-panel-page-draw-cover')).toBe(true)

    const close = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'close' },
    })
    Object.defineProperty(close, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(close)
    expect(document.documentElement.classList.contains('one-panel-page-draw-cover')).toBe(false)
    expect(document.getElementById('one-panel-page-draw-cover-style')).toBeNull()
  })

  it('lets the website show through when that option is on', () => {
    runInject({ enabled: true, seeThrough: true, src: 'page-draw.html' })
    const host = document.getElementById('one-panel-page-draw-host')
    const wrap = host?.shadowRoot?.querySelector('[data-see-through]') as HTMLElement | null
    const iframe = host?.shadowRoot?.querySelector('iframe')
    expect(wrap?.getAttribute('data-see-through')).toBe('true')
    expect(iframe?.style.background).toBe('transparent')
    expect(iframe?.style.opacity).toBe('0')
    iframe?.dispatchEvent(new Event('load'))
    expect(iframe?.style.opacity).toBe('0')
    const ready = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'ready' },
    })
    Object.defineProperty(ready, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(ready)
    expect(iframe?.style.opacity).toBe('')
    const appendAt = source.indexOf('appendChild(host)')
    expect(source.lastIndexOf('paintFill()', appendAt)).toBeLessThan(appendAt)
    expect(source.lastIndexOf('paintFill()', appendAt)).toBeGreaterThan(-1)
    expect(source).toContain("seeThrough ? ';opacity:0' : ''")
    expect(source).toContain("data.action === 'ready'")
    expect(wrap?.getAttribute('data-page-pinned')).toBe('false')
    expect(document.documentElement.classList.contains('one-panel-page-draw-cover')).toBe(false)

    const opaque = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'seeThrough', on: false },
    })
    Object.defineProperty(opaque, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(opaque)
    expect(wrap?.getAttribute('data-see-through')).toBe('false')
    expect(isOpaqueWhite(iframe?.style.background)).toBe(true)
  })

  it('lets the website receive clicks until drawing is resumed', () => {
    const sendMessage = runInject({ enabled: true, src: 'page-draw.html' })
    const host = document.getElementById('one-panel-page-draw-host')
    const wrap = host?.shadowRoot?.querySelector('[data-click-through]') as HTMLElement | null
    const iframe = host?.shadowRoot?.querySelector('iframe')
    const chip = host?.shadowRoot?.querySelector('[role="toolbar"]') as HTMLElement | null
    expect(iframe).toBeTruthy()
    expect(chip?.style.top).toBe('16px')
    expect(chip?.style.right).toBe('16px')
    expect(chip?.style.left).toBe('auto')
    const clickThrough = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'clickThrough', on: true },
    })
    Object.defineProperty(clickThrough, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(clickThrough)
    expect(wrap?.getAttribute('data-click-through')).toBe('true')
    expect(iframe?.style.pointerEvents).toBe('none')
    expect(iframe?.style.visibility).toBe('hidden')
    expect(iframe?.getAttribute('aria-hidden')).toBe('true')
    expect(iframe?.style.background).toBe('transparent')
    expect(chip?.style.display).toBe('flex')
    expect(source).toMatch(/top:16px;right:16px/)
    expect(source).not.toMatch(/left:50%/)
    expect(source).toContain('__tbxRecorderOverlayCmd')
    expect(source).toContain('one-panel-page-draw-update')
    expect(source).toContain('recorderOverlay')
    expect(source).toContain('seeThrough || clickThrough ?')
    expect(source).not.toContain('seeThrough || clickThrough || recording')
    expect(source).toContain("type: 'RECORDER_STOP'")
    expect(source).toContain('fromRecordingEnd')
    expect(source).toContain('hideRecorderDock')
    expect(source).not.toContain("op: 'dock', on: true")
    expect(source).not.toContain('if (recording) setRecorderDock(on)')

    const resume = chip?.querySelector('button')
    expect(resume?.textContent).toBe('Resume drawing')
    resume?.click()
    expect(wrap?.getAttribute('data-click-through')).toBe('false')
    expect(iframe?.style.pointerEvents).toBe('auto')
    expect(iframe?.style.visibility).toBe('visible')
    expect(chip?.style.display).toBe('none')

    const close = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'close' },
    })
    Object.defineProperty(close, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(close)
    expect(document.getElementById('one-panel-page-draw-host')).toBeNull()
    expect(sendMessage).toHaveBeenCalledWith({ type: 'PAGE_DRAW_TAB_STATE', enabled: false })
  })

  it('unmounts when disabled', () => {
    runInject({ enabled: true, src: 'page-draw.html' })
    expect(document.getElementById('one-panel-page-draw-host')).toBeTruthy()
    runInject({ enabled: false })
    expect(document.getElementById('one-panel-page-draw-host')).toBeNull()
  })

  it('opens see-through during recording and hides the recorder dock', () => {
    const overlayCmd = vi.fn()
    ;(window as Window & { __tbxRecorderOverlayCmd?: (cmd: unknown) => void }).__tbxRecorderOverlayCmd =
      overlayCmd
    runInject({
      enabled: true,
      recording: true,
      ownedByRecording: true,
      seeThrough: true,
      src: 'page-draw.html?recording=1',
    })
    const host = document.getElementById('one-panel-page-draw-host')
    const wrap = host?.shadowRoot?.querySelector('[data-recording]') as HTMLElement | null
    const iframe = host?.shadowRoot?.querySelector('iframe')
    expect(host?.getAttribute('data-recording')).toBe('true')
    expect(host?.getAttribute('data-owned-by-recording')).toBe('true')
    expect(wrap?.getAttribute('data-recording')).toBe('true')
    expect(wrap?.getAttribute('data-see-through')).toBe('true')
    expect(wrap?.getAttribute('data-page-pinned')).toBe('true')
    expect(iframe?.style.background).toBe('transparent')
    expect(overlayCmd).toHaveBeenCalledWith({ op: 'dock', on: false })

    const cover = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'seeThrough', on: false },
    })
    Object.defineProperty(cover, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(cover)
    expect(wrap?.getAttribute('data-see-through')).toBe('false')
    expect(wrap?.getAttribute('data-page-pinned')).toBe('false')
    expect(isOpaqueWhite(iframe?.style.background)).toBe(true)
    Reflect.deleteProperty(window, '__tbxRecorderOverlayCmd')
  })

  it('scrolls the live website and reports that offset while recording is see-through', () => {
    runInject({
      enabled: true,
      recording: true,
      seeThrough: true,
      src: 'page-draw.html?recording=1',
    })
    const iframe = document.getElementById('one-panel-page-draw-host')?.shadowRoot?.querySelector('iframe')
    expect(iframe).toBeTruthy()
    const posted: { action?: string; top?: number }[] = []
    if (iframe?.contentWindow) {
      iframe.contentWindow.postMessage = ((data: { action?: string; top?: number }) => {
        posted.push(data)
      }) as typeof iframe.contentWindow.postMessage
    }
    const scroller = document.scrollingElement || document.documentElement
    scroller.scrollTop = 0
    const scrollBy = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'scrollBy', dx: 0, dy: 120, deltaMode: 0 },
    })
    Object.defineProperty(scrollBy, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(scrollBy)
    expect(posted.some((message) => message.action === 'pageScroll')).toBe(true)
    expect(source).toContain("data.action === 'scrollBy'")
    expect(source).toContain("data.action === 'requestScroll'")
    expect(source).toContain('pageScroll')
    expect(source).toContain('data-page-pinned')
  })

  it('keeps an existing board and turns recording on without remounting', () => {
    const overlayCmd = vi.fn()
    ;(window as Window & { __tbxRecorderOverlayCmd?: (cmd: unknown) => void }).__tbxRecorderOverlayCmd =
      overlayCmd
    runInject({ enabled: true, src: 'page-draw.html' })
    const host = document.getElementById('one-panel-page-draw-host')
    runInject({ enabled: true, recording: true, seeThrough: true, src: 'page-draw.html?recording=1' })
    expect(document.getElementById('one-panel-page-draw-host')).toBe(host)
    expect(host?.getAttribute('data-recording')).toBe('true')
    expect(host?.shadowRoot?.querySelector('[data-see-through]')?.getAttribute('data-see-through')).toBe(
      'true',
    )
    expect(overlayCmd).toHaveBeenCalledWith({ op: 'dock', on: false })
    overlayCmd.mockClear()
    runInject({ enabled: false, recordingEnd: true })
    expect(document.getElementById('one-panel-page-draw-host')).toBe(host)
    expect(host?.getAttribute('data-recording')).toBeNull()
    expect(overlayCmd).not.toHaveBeenCalledWith({ op: 'dock', on: true })
    Reflect.deleteProperty(window, '__tbxRecorderOverlayCmd')
  })

  it('does not bring back the leftover recording dock when Click page is on', () => {
    const overlayCmd = vi.fn()
    ;(window as Window & { __tbxRecorderOverlayCmd?: (cmd: unknown) => void }).__tbxRecorderOverlayCmd =
      overlayCmd
    runInject({
      enabled: true,
      recording: true,
      ownedByRecording: true,
      seeThrough: true,
      src: 'page-draw.html?recording=1',
    })
    overlayCmd.mockClear()
    const iframe = document.getElementById('one-panel-page-draw-host')?.shadowRoot?.querySelector('iframe')
    const clickThrough = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'clickThrough', on: true },
    })
    Object.defineProperty(clickThrough, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(clickThrough)
    expect(overlayCmd).not.toHaveBeenCalledWith({ op: 'dock', on: true })
    expect(overlayCmd).not.toHaveBeenCalled()
    Reflect.deleteProperty(window, '__tbxRecorderOverlayCmd')
  })

  it('removes a recording-owned board when recording ends', () => {
    const overlayCmd = vi.fn()
    ;(window as Window & { __tbxRecorderOverlayCmd?: (cmd: unknown) => void }).__tbxRecorderOverlayCmd =
      overlayCmd
    runInject({
      enabled: true,
      recording: true,
      ownedByRecording: true,
      seeThrough: true,
      src: 'page-draw.html?recording=1',
    })
    expect(document.getElementById('one-panel-page-draw-host')).toBeTruthy()
    overlayCmd.mockClear()
    const sendMessage = runInject({ enabled: false, recordingEnd: true })
    expect(document.getElementById('one-panel-page-draw-host')).toBeNull()
    expect(sendMessage).not.toHaveBeenCalledWith({ type: 'RECORDER_STOP' })
    Reflect.deleteProperty(window, '__tbxRecorderOverlayCmd')
  })

  it('stops recording when the overlay is closed instead of showing the leftover dock', () => {
    const overlayCmd = vi.fn()
    ;(window as Window & { __tbxRecorderOverlayCmd?: (cmd: unknown) => void }).__tbxRecorderOverlayCmd =
      overlayCmd
    const sendMessage = runInject({
      enabled: true,
      recording: true,
      ownedByRecording: true,
      seeThrough: true,
      src: 'page-draw.html?recording=1',
    })
    overlayCmd.mockClear()
    sendMessage.mockClear()
    const iframe = document.getElementById('one-panel-page-draw-host')?.shadowRoot?.querySelector('iframe')
    const close = new MessageEvent('message', {
      data: { source: 'one-panel-page-draw', action: 'close' },
    })
    Object.defineProperty(close, 'source', { value: iframe?.contentWindow })
    window.dispatchEvent(close)
    expect(document.getElementById('one-panel-page-draw-host')).toBeNull()
    expect(sendMessage).toHaveBeenCalledWith({ type: 'RECORDER_STOP' })
    expect(overlayCmd).not.toHaveBeenCalledWith({ op: 'dock', on: true })
    Reflect.deleteProperty(window, '__tbxRecorderOverlayCmd')
  })
})

describe('page draw context menu', () => {
  it('adds a top-level Draw on this page item', () => {
    const created: chrome.contextMenus.CreateProperties[] = []
    buildPageDrawMenus((properties) => created.push(properties))
    expect(created[0]?.id).toBe(PAGE_DRAW_MENU_ID)
    expect(created[0]?.title).toBe('Draw on this page')
    expect(isPageDrawMenuItem(PAGE_DRAW_MENU_ID)).toBe(true)
    expect(isPageDrawMenuItem('toolbox.color.pick-page')).toBe(false)
  })
})
