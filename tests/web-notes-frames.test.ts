import { afterEach, describe, expect, it, vi } from 'vitest'

import { findEmbeddingIframe, mapFrameRectToTop } from '@/chrome/content/webNotes/frameGeometry'
import {
  applyFrameSync,
  handleFrameCommand,
  handleFramePointerMove,
  reportFrameHover,
  syncFrameToolbarFromSelection,
  unmountWebNotesFrameAgent,
} from '@/chrome/content/webNotes/frameAgent'
import { mountWebNotesHost } from '@/chrome/content/webNotes/hostMount'
import { handleWebNotesMenuClick } from '@/chrome/background/webNotes'
import { WEB_NOTES_MENU_COMMENT } from '@/chrome/background/webNotes/menus'
import { createComment } from '@/core/webNotes/comments'
import { DEFAULT_WEB_NOTES_SETTINGS, WEB_NOTES_HIT_PAD_ATTR, WEB_NOTES_HOST_ID } from '@/core/webNotes/constants'
import { commentBelongsToFrame, normalizeFrameUrl, stampFrameAnchor } from '@/core/webNotes/frames'

const author = { id: 'local', name: 'You', initials: 'Y' }

afterEach(() => {
  unmountWebNotesFrameAgent()
  document.getElementById(WEB_NOTES_HOST_ID)?.remove()
  document.body.innerHTML = ''
  vi.mocked(chrome.runtime.sendMessage).mockReset()
  vi.mocked(chrome.tabs.sendMessage).mockReset()
})

describe('web notes frame identity', () => {
  it('normalizes frame urls without hashes', () => {
    expect(normalizeFrameUrl('https://app.example/path?q=1#section')).toBe('https://app.example/path?q=1')
  })

  it('keeps top-level comments on the host document and iframe comments in their frame', () => {
    const topComment = createComment({
      pageId: 'p:1',
      type: 'text',
      content: 'host',
      author,
      anchor: { type: 'text', exactText: 'Hello' },
    })
    const frameComment = createComment({
      pageId: 'p:1',
      type: 'text',
      content: 'embed',
      author,
      anchor: { type: 'text', exactText: 'Hello', frameUrl: 'https://embedded.example/view' },
    })
    expect(commentBelongsToFrame(topComment, 'https://host.example/', true)).toBe(true)
    expect(commentBelongsToFrame(topComment, 'https://embedded.example/view', false)).toBe(false)
    expect(commentBelongsToFrame(frameComment, 'https://embedded.example/view', false)).toBe(true)
    expect(commentBelongsToFrame(frameComment, 'https://host.example/', true)).toBe(false)
  })

  it('stamps frameUrl only for nested frames', () => {
    const nested = stampFrameAnchor({ type: 'text', exactText: 'Quote' }, 'https://embedded.example/', false)
    const top = stampFrameAnchor({ type: 'text', exactText: 'Quote' }, 'https://host.example/', true)
    expect(nested.frameUrl).toBe('https://embedded.example/')
    expect(nested.frameSrc).toBe('https://embedded.example/')
    expect(top.frameUrl).toBeUndefined()
  })
})

describe('web notes iframe geometry', () => {
  it('maps child client rects through a scaled iframe', () => {
    const iframe = document.createElement('iframe')
    iframe.getBoundingClientRect = () =>
      ({ left: 100, top: 50, width: 200, height: 100, right: 300, bottom: 150, x: 100, y: 50, toJSON() {} }) as DOMRect
    Object.defineProperty(iframe, 'clientWidth', { value: 400 })
    Object.defineProperty(iframe, 'clientHeight', { value: 200 })
    expect(mapFrameRectToTop(iframe, { left: 20, top: 10, width: 40, height: 20 })).toEqual({
      left: 110,
      top: 55,
      width: 20,
      height: 10,
    })
  })

  it('finds the embedding iframe by src', () => {
    const iframe = document.createElement('iframe')
    iframe.setAttribute('src', 'https://embedded.example/view')
    document.body.appendChild(iframe)
    expect(findEmbeddingIframe('https://embedded.example/view')).toBe(iframe)
    expect(findEmbeddingIframe('https://other.example/view')).toBeNull()
  })
})

describe('web notes overlay hit pads', () => {
  it('creates pads from overlay hits on the content-script host', () => {
    const frame = mountWebNotesHost('chrome-extension://test/web-notes.html')
    expect(frame).toBeTruthy()
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'chrome-extension://test',
        data: { source: 'one-panel-web-notes', action: 'hits', rects: [{ x: 16, y: 24, w: 36, h: 36 }] },
      }),
    )
    const pad = document
      .getElementById(WEB_NOTES_HOST_ID)
      ?.shadowRoot?.querySelector(`[${WEB_NOTES_HIT_PAD_ATTR}]`) as HTMLElement | null
    expect(pad).toBeTruthy()
    expect(frame!.style.pointerEvents).toBe('none')
    pad?.dispatchEvent(new Event('pointerenter'))
    expect(frame!.style.pointerEvents).toBe('auto')
  })
})

describe('web notes frame agent', () => {
  it('relays add-comment with the current frame url', async () => {
    const sent: Array<Record<string, unknown>> = []
    vi.mocked(chrome.runtime.sendMessage).mockImplementation(async (message) => {
      const payload = message as unknown as Record<string, unknown>
      sent.push(payload)
      if (payload.type === 'WEB_NOTES_GET_STATE') {
        return {
          ok: true,
          data: {
            settings: { ...DEFAULT_WEB_NOTES_SETTINGS, selectionToolbarEnabled: true, textCommentsEnabled: true },
            comments: [],
            unsupported: false,
          },
        }
      }
      return { ok: true, data: { ok: true } }
    })
    await handleFrameCommand('add-comment', { x: 12, y: 18 }, 'Selected phrase')
    const selection = sent.find((item) => item.type === 'WEB_NOTES_FRAME_SELECTION')
    expect(selection).toMatchObject({
      intent: 'add-comment',
      text: 'Selected phrase',
      frameUrl: location.href,
    })
    expect((selection?.anchor as { frameUrl?: string } | undefined)?.frameUrl ?? location.href).toBeTruthy()
    expect(document.getElementById('one-panel-web-notes-frame-chip')).toBeNull()
  })

  it('hides the overlay toolbar when iframe selection is cleared', async () => {
    const sent: Array<Record<string, unknown>> = []
    vi.mocked(chrome.runtime.sendMessage).mockImplementation(async (message) => {
      const payload = message as unknown as Record<string, unknown>
      sent.push(payload)
      return { ok: true, data: { ok: true } }
    })
    applyFrameSync({
      settings: {
        ...DEFAULT_WEB_NOTES_SETTINGS,
        inPageCommentsVisible: true,
        selectionToolbarEnabled: true,
        textCommentsEnabled: true,
      },
      comments: [],
    })
    document.body.innerHTML = '<p id="quote">Selected phrase</p>'
    const textNode = document.getElementById('quote')?.firstChild as Text
    const range = document.createRange()
    range.setStart(textNode, 0)
    range.setEnd(textNode, 8)
    range.getBoundingClientRect = () => ({ left: 24, top: 64, width: 42, height: 18 }) as DOMRect
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    await syncFrameToolbarFromSelection()
    expect(sent.some((item) => item.type === 'WEB_NOTES_FRAME_SELECTION' && item.intent === 'toolbar')).toBe(true)
    expect(document.getElementById('one-panel-web-notes-frame-chip')).toBeNull()

    selection?.removeAllRanges()
    sent.length = 0
    await syncFrameToolbarFromSelection()
    expect(sent).toEqual([expect.objectContaining({ type: 'WEB_NOTES_FRAME_SELECTION', intent: 'clear' })])
  })

  it('does not show the iframe selection toolbar while comments are hidden', async () => {
    const sent: Array<Record<string, unknown>> = []
    vi.mocked(chrome.runtime.sendMessage).mockImplementation(async (message) => {
      sent.push(message as unknown as Record<string, unknown>)
      return { ok: true, data: { ok: true } }
    })
    applyFrameSync({
      settings: {
        ...DEFAULT_WEB_NOTES_SETTINGS,
        inPageCommentsVisible: false,
        selectionToolbarEnabled: true,
        textCommentsEnabled: true,
      },
      comments: [],
    })
    document.body.innerHTML = '<p id="quote">Selected phrase</p>'
    const textNode = document.getElementById('quote')?.firstChild as Text
    const range = document.createRange()
    range.setStart(textNode, 0)
    range.setEnd(textNode, 8)
    range.getBoundingClientRect = () => ({ left: 24, top: 64, width: 42, height: 18 }) as DOMRect
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)

    await syncFrameToolbarFromSelection()

    expect(sent.some((item) => item.type === 'WEB_NOTES_FRAME_SELECTION' && item.intent === 'toolbar')).toBe(false)
  })

  it('relays hover over an iframe highlight to the overlay', async () => {
    const sent: Array<Record<string, unknown>> = []
    vi.mocked(chrome.runtime.sendMessage).mockImplementation(async (message) => {
      sent.push(message as unknown as Record<string, unknown>)
      return { ok: true, data: { ok: true } }
    })
    applyFrameSync({
      settings: {
        ...DEFAULT_WEB_NOTES_SETTINGS,
        inPageCommentsVisible: true,
        hoverPreviews: true,
      },
      comments: [],
    })
    await reportFrameHover('c-iframe', { left: 12, top: 40, width: 80, height: 16 })
    expect(sent).toEqual([
      expect.objectContaining({
        type: 'WEB_NOTES_FRAME_HOVER',
        id: 'c-iframe',
        rect: { left: 12, top: 40, width: 80, height: 16 },
        frameUrl: location.href,
      }),
    ])
    sent.length = 0
    await reportFrameHover('c-iframe', { left: 12, top: 40, width: 80, height: 16 })
    expect(sent).toEqual([])
    await reportFrameHover(null)
    expect(sent).toEqual([expect.objectContaining({ type: 'WEB_NOTES_FRAME_HOVER', id: null })])
    sent.length = 0
    await handleFramePointerMove(0, 0)
    expect(sent).toEqual([])
  })

  it('does not mount the overlay host when syncing a subframe', () => {
    applyFrameSync({
      settings: { ...DEFAULT_WEB_NOTES_SETTINGS, inPageCommentsVisible: true },
      comments: [
        createComment({
          pageId: 'p:1',
          type: 'text',
          content: 'embed',
          author,
          selectedText: 'Hello',
          anchor: { type: 'text', exactText: 'Hello', frameUrl: 'https://other.example/' },
        }),
      ],
    })
    expect(document.getElementById(WEB_NOTES_HOST_ID)).toBeNull()
  })
})

describe('web notes menu frame targeting', () => {
  it('sends add-comment to the clicked subframe', async () => {
    vi.mocked(chrome.tabs.sendMessage).mockImplementation(async (_tabId, message) => {
      if ((message as { type?: string }).type === 'WEB_NOTES_PING') return { ok: true }
      return { ok: true }
    })
    await handleWebNotesMenuClick(
      WEB_NOTES_MENU_COMMENT,
      {
        menuItemId: WEB_NOTES_MENU_COMMENT,
        editable: false,
        selectionText: 'Quote',
        frameId: 7,
        pageUrl: 'https://example.com/',
      } as chrome.contextMenus.OnClickData,
      { id: 1, url: 'https://example.com/', windowId: 1 } as chrome.tabs.Tab,
    )
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ type: 'WEB_NOTES_COMMAND', intent: 'add-comment', selectionText: 'Quote' }),
      { frameId: 7 },
    )
  })
})
