import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as runtime from '@/chrome/content/linkPreview/runtime'
import { LINK_PREVIEW_HOST_ID } from '@/core/link-preview/constants'
import { LINK_PREVIEW_SOURCE, type CardInit } from '@/core/link-preview/protocol'
import { normalizeLinkPreviewSettings } from '@/core/link-preview/settings'

const ON = normalizeLinkPreviewSettings({
  enabled: true,
  hoverDelayMs: 500,
  closeDelayMs: 300,
  keyboardShortcut: 'Alt+L',
  animations: false,
})

function shadowRoot(): ShadowRoot | null {
  return document.getElementById(LINK_PREVIEW_HOST_ID)?.shadowRoot ?? null
}

/** Each preview is one iframe (the card page). A card that is fading out no longer counts. */
function cards(): HTMLIFrameElement[] {
  return Array.from(
    shadowRoot()?.querySelectorAll<HTMLIFrameElement>(
      'iframe[data-lp-card]:not([data-closing="true"])',
    ) ?? [],
  )
}

function link(href: string, text = 'link text'): HTMLAnchorElement {
  const a = document.createElement('a')
  a.setAttribute('href', href)
  a.textContent = text
  document.body.append(a)
  return a
}

function fire(target: Element, type: string, init: MouseEventInit = {}) {
  target.dispatchEvent(
    new MouseEvent(type, { bubbles: true, composed: true, cancelable: true, ...init }),
  )
}

/** Simulates a message from a card page, the way the browser delivers it to the host window. */
function fromCard(frame: HTMLIFrameElement, data: Record<string, unknown>) {
  window.dispatchEvent(
    new MessageEvent('message', {
      data: { source: LINK_PREVIEW_SOURCE, ...data },
      source: frame.contentWindow,
    }),
  )
}

describe('link preview runtime', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    document.body.innerHTML = ''
    history.replaceState(null, '', '/articles/index.html')
  })

  afterEach(() => {
    runtime.stop()
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('opens a card only after the hover delay and closes after the close delay', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/guide')

    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(499)
    expect(cards()).toHaveLength(0)
    vi.advanceTimersByTime(1)
    expect(cards()).toHaveLength(1)

    fire(anchor, 'mouseout')
    vi.advanceTimersByTime(299)
    expect(cards()).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(cards()).toHaveLength(0)
  })

  it('cancels a pending open when the pointer leaves before the delay', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/guide')
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(200)
    fire(anchor, 'mouseout')
    vi.advanceTimersByTime(2000)
    expect(cards()).toHaveLength(0)
  })

  it('does not preview javascript, mailto or same-page fragment links on hover', () => {
    runtime.start(ON)
    for (const href of ['javascript:void(0)', 'mailto:me@example.org', '#top']) {
      const anchor = link(href)
      fire(anchor, 'mouseover')
      vi.advanceTimersByTime(1000)
      fire(anchor, 'mouseout')
      vi.advanceTimersByTime(1000)
    }
    expect(cards()).toHaveLength(0)
  })

  it('never creates a second host or card for repeated starts and rapid hovers', () => {
    runtime.start(ON)
    runtime.start(ON)
    expect(document.querySelectorAll(`#${LINK_PREVIEW_HOST_ID}`)).toHaveLength(1)
    const anchor = link('https://docs.example.org/guide')
    for (let i = 0; i < 5; i++) {
      fire(anchor, 'mouseover')
      fire(anchor, 'mouseout')
    }
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(600)
    expect(cards()).toHaveLength(1)
  })

  it('keeps the card open while the pointer moves from the link into the card', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/guide')
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(500)
    const card = cards()[0]
    fire(anchor, 'mouseout')
    card.dispatchEvent(new Event('pointerenter'))
    vi.advanceTimersByTime(5000)
    expect(cards()).toHaveLength(1)
    card.dispatchEvent(new Event('pointerleave'))
    vi.advanceTimersByTime(300)
    expect(cards()).toHaveLength(0)
  })

  it('keyboard shortcut still previews the link under the pointer when automatic hover is off', () => {
    runtime.start({ ...ON, hoverEnabled: false })
    const anchor = link('https://docs.example.org/hover-off')
    fire(anchor, 'mouseover')
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'l',
        altKey: true,
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    )
    expect(cards()).toHaveLength(1)
  })

  it('keyboard shortcut previews the link under the pointer when nothing is focused', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/hovered')
    fire(anchor, 'mouseover')
    // Press before the hover delay elapses, so only the shortcut can open the card.
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'l',
        altKey: true,
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    )
    expect(cards()).toHaveLength(1)
  })

  it('keyboard shortcut previews the focused link and Escape closes it', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/guide')
    anchor.focus()
    const key = new KeyboardEvent('keydown', {
      key: 'l',
      altKey: true,
      bubbles: true,
      composed: true,
      cancelable: true,
    })
    anchor.dispatchEvent(key)
    expect(key.defaultPrevented).toBe(true)
    expect(cards()).toHaveLength(1)
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    )
    expect(cards()).toHaveLength(0)
  })

  it('ignores the shortcut when focus is not on a link', () => {
    runtime.start(ON)
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'p', altKey: true, bubbles: true, composed: true }),
    )
    expect(cards()).toHaveLength(0)
  })

  it('does nothing while disabled and removes every node when stopped', () => {
    runtime.start({ ...ON, enabled: false, hoverEnabled: false })
    expect(document.getElementById(LINK_PREVIEW_HOST_ID)).toBeNull()

    runtime.start(ON)
    const anchor = link('https://docs.example.org/guide')
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(500)
    expect(cards()).toHaveLength(1)

    runtime.stop()
    expect(document.getElementById(LINK_PREVIEW_HOST_ID)).toBeNull()
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(1000)
    expect(document.getElementById(LINK_PREVIEW_HOST_ID)).toBeNull()
  })

  it('pins a card from its page so pointer leaving does not close it, and unpinning makes it transient again', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/guide')
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(500)
    const frame = cards()[0]
    fromCard(frame, { type: 'pin' })
    expect(frame.isConnected).toBe(true)

    fire(anchor, 'mouseout')
    vi.advanceTimersByTime(5000)
    expect(cards()).toHaveLength(1)

    fromCard(frame, { type: 'pin' })
    vi.advanceTimersByTime(300)
    expect(cards()).toHaveLength(0)
  })

  it('caps pinned previews at three and closes the oldest', () => {
    runtime.start({ ...ON, keepPinnedOpen: true })
    for (let i = 0; i < 4; i++) {
      const anchor = link(`https://docs.example.org/page-${i}`)
      fire(anchor, 'mouseover')
      vi.advanceTimersByTime(500)
      fromCard(cards().at(-1)!, { type: 'pin' })
    }
    expect(cards()).toHaveLength(3)
  })

  it('sends the card its page details, kind and theme once the card page reports ready', () => {
    runtime.start(ON)
    const anchor = link('https://cdn.example.org/cat.png', 'cat')
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(500)
    const frame = cards()[0]
    const post = vi.fn()
    Object.defineProperty(frame, 'contentWindow', {
      value: { postMessage: post },
      configurable: true,
    })
    fromCard(frame, { type: 'ready' })
    const init = post.mock.calls[0][0].payload as CardInit
    expect(init.kind).toBe('image')
    expect(init.url).toBe('https://cdn.example.org/cat.png')
    expect(init.pageUrl).toBe(location.href)
  })

  it('opens at the larger default size', () => {
    runtime.start({ ...ON, animations: true })
    const anchor = link('https://docs.example.org/guide')
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(500)
    const frame = cards()[0]
    // Large by default, but never wider than the window minus the action strip and margins.
    expect(frame.style.width).toBe(`${Math.min(720, window.innerWidth - 16 - 40 - 6)}px`)
    expect(frame.style.height).toBe(`${Math.min(560, window.innerHeight - 16)}px`)
    expect(frame.dataset.side).toBeDefined()
  })

  it('handles the context-menu entry point for a URL that was right-clicked', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/menu-link')
    fire(anchor, 'contextmenu')
    runtime.openFromMenu('https://docs.example.org/menu-link')
    expect(cards()).toHaveLength(1)
  })

  it('ignores messages from windows that are not its card pages', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/guide')
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(500)
    const frame = cards()[0]
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: LINK_PREVIEW_SOURCE, type: 'close' },
        source: window,
      }),
    )
    expect(frame.isConnected).toBe(true)
  })

  it('moves a dragged card with the host, clamped to the viewport, and stops following its link', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/guide')
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(500)
    const frame = cards()[0]
    const startLeft = parseFloat(frame.style.left)
    const startTop = parseFloat(frame.style.top)
    fromCard(frame, { type: 'move', dx: 40, dy: 25 })
    expect(parseFloat(frame.style.left)).toBe(startLeft + 40)
    expect(parseFloat(frame.style.top)).toBe(startTop + 25)
    fromCard(frame, { type: 'move', dx: -100000, dy: -100000 })
    expect(parseFloat(frame.style.left)).toBe(0)
    expect(parseFloat(frame.style.top)).toBe(0)
  })

  it('docks a card to the right sidebar and keeps it there when the page scrolls', () => {
    runtime.start(ON)
    const anchor = link('https://docs.example.org/guide')
    fire(anchor, 'mouseover')
    vi.advanceTimersByTime(500)
    const frame = cards()[0]
    fromCard(frame, { type: 'dock', dock: 'right' })
    // The vertical action strip sits on the right screen edge, so the card leaves room for its column.
    expect(frame.style.top).toBe('8px')
    expect(frame.style.height).toBe(`${window.innerHeight - 16}px`)
    expect(parseFloat(frame.style.left)).toBe(window.innerWidth - 8 - 40 - 6 - 440)
    window.dispatchEvent(new Event('scroll'))
    vi.advanceTimersByTime(20)
    expect(cards()).toHaveLength(1)
    expect(parseFloat(frame.style.left)).toBe(window.innerWidth - 8 - 40 - 6 - 440)
  })
})
