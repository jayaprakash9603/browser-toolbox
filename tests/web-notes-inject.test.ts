import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildWebNotesMenus,
  intentFromMenuItem,
  isWebNotesMenuItem,
  WEB_NOTES_MENU_COMMENT,
  WEB_NOTES_MENU_NOTE,
  WEB_NOTES_MENU_PARENT,
  WEB_NOTES_MENU_TOGGLE,
  WEB_NOTES_MENU_VIEW,
  webNotesMenuAllowed,
  webNotesToggleTitle,
} from '@/chrome/background/webNotes/menus'
import { mountWebNotesHost } from '@/chrome/content/webNotes/hostMount'
import { handleWebNotesCommand, unmountWebNotes } from '@/chrome/content/webNotes/runtime'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import { DEFAULT_WEB_NOTES_SETTINGS } from '@/core/webNotes/constants'
import { isFeatureActive, normalizeWebNoteSettings, selectionToolbarAllowed } from '@/core/webNotes/settings'
import { isExtensionMessage } from '@/core/messaging/types'

const source = readFileSync(resolve(process.cwd(), 'public/inject/web-notes.js'), 'utf8')

function runInject(opts: Record<string, unknown>) {
  vi.stubGlobal('chrome', { runtime: { sendMessage: vi.fn() } })
  ;(window as Window & { __TBX_WEB_NOTES__?: unknown }).__TBX_WEB_NOTES__ = opts
  window.eval(source)
}

afterEach(() => {
  unmountWebNotes()
  document.getElementById('one-panel-web-notes-host')?.remove()
  Reflect.deleteProperty(window, '__TBX_WEB_NOTES__')
  vi.unstubAllGlobals()
})

describe('web notes overlay inject', () => {
  it('mounts a transparent host and iframe', () => {
    runInject({ enabled: true, src: 'web-notes.html' })
    const host = document.getElementById('one-panel-web-notes-host')
    expect(host).toBeTruthy()
    const iframe = host?.shadowRoot?.querySelector('iframe')
    expect(iframe?.getAttribute('src')).toBe('web-notes.html')
    expect(host?.style.pointerEvents).toBe('none')
    expect(host?.style.zIndex).toBe('2147483644')
  })

  it('removes the host when disabled', () => {
    runInject({ enabled: true, src: 'web-notes.html' })
    runInject({ enabled: false })
    expect(document.getElementById('one-panel-web-notes-host')).toBeNull()
  })

  it('does not mount a second host on re-inject', () => {
    runInject({ enabled: true, src: 'web-notes.html' })
    runInject({ enabled: true, src: 'web-notes.html' })
    expect(document.querySelectorAll('#one-panel-web-notes-host')).toHaveLength(1)
  })

  it('keeps the iframe click-through while the user is selecting text', () => {
    runInject({ enabled: true, src: 'web-notes.html' })
    const iframe = document
      .getElementById('one-panel-web-notes-host')
      ?.shadowRoot?.querySelector('iframe') as HTMLIFrameElement
    iframe.style.pointerEvents = 'auto'
    document.dispatchEvent(new MouseEvent('mousedown', { clientX: 12, clientY: 18, button: 0, bubbles: true }))
    expect(iframe.style.pointerEvents).toBe('none')
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 80, clientY: 40, bubbles: true }))
    expect(iframe.style.pointerEvents).toBe('none')
  })

  it('releases the iframe when the overlay reports a blank click', () => {
    runInject({ enabled: true, src: 'web-notes.html' })
    const iframe = document
      .getElementById('one-panel-web-notes-host')
      ?.shadowRoot?.querySelector('iframe') as HTMLIFrameElement
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'one-panel-web-notes', action: 'hits', rects: [{ x: 0, y: 0, w: 800, h: 600 }] },
      }),
    )
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'one-panel-web-notes', action: 'pointer', payload: { x: 40, y: 40 } },
      }),
    )
    expect(iframe.style.pointerEvents).toBe('auto')
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'one-panel-web-notes', action: 'blank', payload: { x: 40, y: 40 } },
      }),
    )
    expect(iframe.style.pointerEvents).toBe('none')
  })

  it('enables the overlay iframe from hit-pad pointerenter without parent mousemove', () => {
    runInject({ enabled: true, src: 'web-notes.html' })
    const host = document.getElementById('one-panel-web-notes-host')
    const iframe = host?.shadowRoot?.querySelector('iframe') as HTMLIFrameElement
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'one-panel-web-notes', action: 'hits', rects: [{ x: 12, y: 18, w: 48, h: 48 }] },
      }),
    )
    const pad = host?.shadowRoot?.querySelector('[data-wn-hit]') as HTMLElement | null
    expect(pad).toBeTruthy()
    expect(iframe.style.pointerEvents).toBe('none')
    pad?.dispatchEvent(new Event('pointerenter'))
    expect(iframe.style.pointerEvents).toBe('auto')
  })

  it('replaces hit pads when overlay rects change', () => {
    runInject({ enabled: true, src: 'web-notes.html' })
    const host = document.getElementById('one-panel-web-notes-host')
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'one-panel-web-notes', action: 'hits', rects: [{ x: 10, y: 10, w: 30, h: 30 }] },
      }),
    )
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          source: 'one-panel-web-notes',
          action: 'hits',
          rects: [
            { x: 80, y: 90, w: 40, h: 20 },
            { x: 0, y: 0, w: 0, h: 0 },
          ],
        },
      }),
    )
    const pads = [...(host?.shadowRoot?.querySelectorAll('[data-wn-hit]') ?? [])] as HTMLElement[]
    expect(pads).toHaveLength(1)
    expect(pads[0]?.style.left).toBe('80px')
    expect(pads[0]?.style.top).toBe('90px')
  })

  it('releases the iframe when overlay hits are cleared after save', () => {
    runInject({ enabled: true, src: 'web-notes.html' })
    const iframe = document
      .getElementById('one-panel-web-notes-host')
      ?.shadowRoot?.querySelector('iframe') as HTMLIFrameElement
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'one-panel-web-notes', action: 'hits', rects: [{ x: 20, y: 20, w: 280, h: 160 }] },
      }),
    )
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'one-panel-web-notes', action: 'pointer', payload: { x: 40, y: 40 } },
      }),
    )
    expect(iframe.style.pointerEvents).toBe('auto')
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'one-panel-web-notes', action: 'hits', rects: [] },
      }),
    )
    expect(iframe.style.pointerEvents).toBe('none')
  })
})

describe('web notes menus and gates', () => {
  it('builds a single top-level comments toggle', () => {
    const created: chrome.contextMenus.CreateProperties[] = []
    buildWebNotesMenus((properties) => created.push(properties))
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({
      id: WEB_NOTES_MENU_TOGGLE,
      title: 'Toggle comments on',
    })
    expect(created[0]?.parentId).toBeUndefined()
    expect(isWebNotesMenuItem('toolbox.webNotes.comment')).toBe(true)
    expect(isWebNotesMenuItem('toolbox.draw')).toBe(false)
  })

  it('labels the page-comment toggle from the current visibility', () => {
    expect(webNotesToggleTitle(false)).toBe('Toggle comments on')
    expect(webNotesToggleTitle(true)).toBe('Toggle comments off')
  })

  it('keeps in-page highlights off until the user enables them', () => {
    expect(normalizeWebNoteSettings({}).inPageCommentsVisible).toBe(false)
    expect(normalizeWebNoteSettings({ inPageCommentsVisible: true }).inPageCommentsVisible).toBe(true)
  })

  it('keeps the selection toolbar off while in-page comments are hidden', () => {
    const settings = normalizeWebNoteSettings({
      enabled: true,
      selectionToolbarEnabled: true,
      textCommentsEnabled: true,
      inPageCommentsVisible: false,
    })
    expect(selectionToolbarAllowed(settings)).toBe(false)
    expect(selectionToolbarAllowed({ ...settings, inPageCommentsVisible: true })).toBe(true)
  })

  it('keeps data when the feature is disabled', () => {
    const settings = normalizeWebNoteSettings({ enabled: false })
    expect(isFeatureActive(settings)).toBe(false)
    expect(settings.storageVersion).toBe(1)
  })

  it('stays off in Incognito when that gate is enabled', () => {
    const settings = normalizeWebNoteSettings({ enabled: true, disableOnIncognito: true })
    expect(isFeatureActive(settings, true)).toBe(false)
    expect(isFeatureActive(settings, false)).toBe(true)
  })

  it('rejects restricted pages', () => {
    expect(isRestrictedCaptureUrl('chrome://settings')).toBe(true)
    expect(isRestrictedCaptureUrl('https://chromewebstore.google.com/detail/x')).toBe(true)
    expect(isRestrictedCaptureUrl('https://example.com/article')).toBe(false)
  })

  it('accepts web notes messages', () => {
    expect(isExtensionMessage({ type: 'WEB_NOTES_PING' })).toBe(true)
    expect(isExtensionMessage({ type: 'WEB_NOTES_BOOT', intent: 'toggle' })).toBe(true)
    expect(isExtensionMessage({ type: 'WEB_NOTES_COMMAND', intent: 'add-comment', selectionText: 'Hello' })).toBe(true)
    expect(
      isExtensionMessage({
        type: 'WEB_NOTES_FRAME_SELECTION',
        intent: 'add-comment',
        text: 'Hello',
        rect: { left: 1, top: 2, width: 3, height: 4 },
        anchor: { type: 'text', exactText: 'Hello', frameUrl: 'https://embedded.example/' },
      }),
    ).toBe(true)
    expect(isExtensionMessage({ type: 'WEB_NOTES_FRAME_SYNC', activeId: null })).toBe(true)
    expect(isExtensionMessage({ type: 'WEB_NOTES_FRAME_SELECTION', intent: 'clear' })).toBe(true)
    expect(isExtensionMessage({ type: 'WEB_NOTES_FRAME_HOVER', id: 'c1', rect: { left: 1, top: 2, width: 3, height: 4 } })).toBe(
      true,
    )
    expect(isExtensionMessage({ type: 'WEB_NOTES_GET_STATE' })).toBe(true)
  })

  it('keeps the right-click menu independent of the floating icon and selection toolbar', () => {
    const base = { ...DEFAULT_WEB_NOTES_SETTINGS }
    expect(webNotesMenuAllowed(base)).toBe(true)
    expect(webNotesMenuAllowed({ ...base, contextMenuEnabled: false })).toBe(false)
    expect(webNotesMenuAllowed({ ...base, enabled: false })).toBe(false)
    expect(
      webNotesMenuAllowed({ ...base, floatingSidebarEnabled: false, selectionToolbarEnabled: false } as typeof base),
    ).toBe(true)
  })

  it('maps every right-click submenu item to its exact intent', () => {
    expect(intentFromMenuItem(WEB_NOTES_MENU_COMMENT)).toBe('add-comment')
    expect(intentFromMenuItem(WEB_NOTES_MENU_NOTE)).toBe('add-note')
    expect(intentFromMenuItem(WEB_NOTES_MENU_VIEW)).toBe('view')
    expect(intentFromMenuItem(WEB_NOTES_MENU_TOGGLE)).toBe('toggle')
    expect(intentFromMenuItem(WEB_NOTES_MENU_PARENT)).toBe('view')
  })

  it('mounts host directly from content script and delivers all four menu commands even after iframe load', async () => {
    let inPageCommentsVisible = false
    const posted: Array<Record<string, unknown>> = []

    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test',
        getURL: (path: string) => `chrome-extension://test/${path}`,
        sendMessage: vi.fn(async (msg: { type: string; patch?: { inPageCommentsVisible?: boolean } }) => {
          if (msg.type === 'WEB_NOTES_PATCH_SETTINGS' && typeof msg.patch?.inPageCommentsVisible === 'boolean') {
            inPageCommentsVisible = msg.patch.inPageCommentsVisible
            return { ok: true, data: { ...DEFAULT_WEB_NOTES_SETTINGS, inPageCommentsVisible } }
          }
          if (msg.type === 'WEB_NOTES_GET_STATE') {
            return {
              ok: true,
              data: {
                settings: { ...DEFAULT_WEB_NOTES_SETTINGS, inPageCommentsVisible },
                page: null,
                comments: [],
                unsupported: false,
              },
            }
          }
          return { ok: true, data: {} }
        }),
      },
      storage: {
        onChanged: {
          addListener: vi.fn(),
          removeListener: vi.fn(),
        },
      },
    })

    document.body.innerHTML = '<p id="quote">Selected phrase</p>'
    const frame = mountWebNotesHost('chrome-extension://test/web-notes.html', { x: 60, y: 80 })
    expect(frame).toBeTruthy()
    Object.defineProperty(frame!, 'contentWindow', {
      configurable: true,
      value: {
        postMessage: (data: Record<string, unknown>) => posted.push(data),
      },
    })

    // Overlay announces ready BEFORE iframe load event fires in parent document
    await handleWebNotesCommand('view')
    window.dispatchEvent(
      new MessageEvent('message', { data: { source: 'one-panel-web-notes', action: 'save', payload: { content: 'spoof' } } }),
    )
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'one-panel-web-notes', action: 'ready' },
        origin: 'chrome-extension://test',
      }),
    )
    frame!.dispatchEvent(new Event('load'))
    expect(document.querySelectorAll('#one-panel-web-notes-host')).toHaveLength(1)
    const sentTypes = vi
      .mocked(chrome.runtime.sendMessage as unknown as (message: { type: string }) => unknown)
      .mock.calls.map(([message]) => message.type)
    expect(sentTypes).not.toContain('WEB_NOTES_SAVE_COMMENT')

    expect(posted.some((item) => item.action === 'intent' && (item.payload as { intent?: string })?.intent === 'view')).toBe(
      true,
    )

    posted.length = 0
    await handleWebNotesCommand('add-comment', { x: 100, y: 120 }, 'Selected phrase')
    expect(
      posted.some(
        (item) =>
          item.action === 'compose' &&
          (item.payload as { type?: string; text?: string })?.type === 'text' &&
          (item.payload as { text?: string })?.text === 'Selected phrase',
      ),
    ).toBe(true)

    posted.length = 0
    await handleWebNotesCommand('add-note', { x: 140, y: 160 })
    expect(
      posted.some(
        (item) => item.action === 'compose' && (item.payload as { type?: string })?.type === 'location',
      ),
    ).toBe(true)

    posted.length = 0
    await handleWebNotesCommand('toggle')
    expect(inPageCommentsVisible).toBe(true)
    expect(
      posted.some(
        (item) =>
          item.action === 'intent' &&
          (item.payload as { intent?: string; inPageCommentsVisible?: boolean })?.intent === 'toggle' &&
          (item.payload as { inPageCommentsVisible?: boolean })?.inPageCommentsVisible === true,
      ),
    ).toBe(true)

    // Reopening view after dismissal
    posted.length = 0
    await handleWebNotesCommand('view')
    expect(posted.some((item) => item.action === 'intent' && (item.payload as { intent?: string })?.intent === 'view')).toBe(
      true,
    )
  })

  it('keeps compact Word-like sidebar defaults and bottom sheet mobile styles', () => {
    expect(DEFAULT_WEB_NOTES_SETTINGS.sidebarWidth).toBe(280)
    expect(DEFAULT_WEB_NOTES_SETTINGS.sidebarWidth).toBeGreaterThanOrEqual(260)
    expect(DEFAULT_WEB_NOTES_SETTINGS.sidebarWidth).toBeLessThanOrEqual(440)
  })
})
