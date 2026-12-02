import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildWebNotesMenus,
  isWebNotesMenuItem,
  WEB_NOTES_MENU_PARENT,
  WEB_NOTES_MENU_TOGGLE,
  webNotesToggleTitle,
} from '@/chrome/background/webNotes/menus'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import { isFeatureActive, normalizeWebNoteSettings } from '@/core/webNotes/settings'
import { isExtensionMessage } from '@/core/messaging/types'

const source = readFileSync(resolve(process.cwd(), 'public/inject/web-notes.js'), 'utf8')

function runInject(opts: Record<string, unknown>) {
  vi.stubGlobal('chrome', { runtime: { sendMessage: vi.fn() } })
  ;(window as Window & { __TBX_WEB_NOTES__?: unknown }).__TBX_WEB_NOTES__ = opts
  window.eval(source)
}

afterEach(() => {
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
})

describe('web notes menus and gates', () => {
  it('builds a dedicated parent menu', () => {
    const created: chrome.contextMenus.CreateProperties[] = []
    buildWebNotesMenus((properties) => created.push(properties))
    expect(created[0]?.id).toBe(WEB_NOTES_MENU_PARENT)
    expect(created.find((item) => item.id === WEB_NOTES_MENU_TOGGLE)?.title).toBe('Toggle comments on')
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
    expect(isExtensionMessage({ type: 'WEB_NOTES_BOOT', intent: 'toggle' })).toBe(true)
    expect(isExtensionMessage({ type: 'WEB_NOTES_GET_STATE' })).toBe(true)
  })
})
