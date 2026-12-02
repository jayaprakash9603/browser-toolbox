import { describe, expect, it } from 'vitest'

import { mapDocumentText } from '@/chrome/content/webNotes/domText'
import {
  clearHighlights,
  getDocumentTextMap,
  hitResolvedComment,
  invalidateDocumentTextMap,
  paintHighlights,
  rangeForComment,
  resolveComments,
} from '@/chrome/content/webNotes/highlights'
import { captureSelection, captureSelectionFromText } from '@/chrome/content/webNotes/selection'
import { createComment } from '@/core/webNotes/comments'
import { DEFAULT_WEB_NOTES_SETTINGS } from '@/core/webNotes/constants'
import { createTextAnchor } from '@/core/webNotes/anchors'

const author = { id: 'local', name: 'You', initials: 'Y' }

describe('web notes document mapping', () => {
  it('maps visible text and resolves comments from one snapshot', () => {
    document.body.innerHTML = '<p>React is a JavaScript library for building user interfaces.</p>'
    invalidateDocumentTextMap()
    const map = mapDocumentText()
    expect(map.text).toContain('React is a JavaScript library')
    const start = map.text.indexOf('React is a JavaScript library')
    const comment = createComment({
      pageId: 'p:1',
      type: 'text',
      content: 'Remember this',
      author,
      selectedText: 'React is a JavaScript library',
      anchor: createTextAnchor(map.text, start, start + 'React is a JavaScript library'.length),
    })
    const resolved = resolveComments([comment], DEFAULT_WEB_NOTES_SETTINGS, map)
    expect(resolved[0]?.needsReattach).toBe(false)
    expect(resolved[0]?.start).toBe(start)
  })

  it('hits a resolved highlight from viewport coordinates', () => {
    expect(
      hitResolvedComment(
        [{ commentId: 'c1', confidence: 1, needsReattach: false, rects: [{ left: 10, top: 10, width: 40, height: 12 }] }],
        20,
        16,
      ),
    ).toBe('c1')
    expect(
      hitResolvedComment(
        [{ commentId: 'c1', confidence: 1, needsReattach: false, rects: [{ left: 10, top: 10, width: 40, height: 12 }] }],
        90,
        16,
      ),
    ).toBeNull()
  })

  it('captures single-word selections and resolves context-menu selectionText fallbacks', () => {
    document.body.innerHTML = '<p id="target">Hello world</p>'
    invalidateDocumentTextMap()
    const textNode = document.getElementById('target')?.firstChild as Text
    const range = document.createRange()
    range.setStart(textNode, 0)
    range.setEnd(textNode, 5)
    range.getBoundingClientRect = () => ({ left: 24, top: 64, width: 42, height: 18 }) as DOMRect
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)

    const captured = captureSelection()
    expect(captured?.text).toBe('Hello')
    expect(captured?.anchor.exactText).toBe('Hello')
    expect(captured?.rect).toEqual({ left: 24, top: 64, width: 42, height: 18 })

    selection?.removeAllRanges()
    const fallback = captureSelectionFromText('Hello', { x: 100, y: 120 })
    expect(fallback?.text).toBe('Hello')
    expect(fallback?.anchor.exactText).toBe('Hello')
  })

  it('paints a page highlight only for the hovered or sidebar-selected comment', () => {
    document.body.innerHTML = '<p id="quote">Every Calculator You Need</p>'
    invalidateDocumentTextMap()
    const map = getDocumentTextMap()
    const start = map.text.indexOf('Every Calculator You Need')
    const comment = createComment({
      pageId: 'p:1',
      type: 'text',
      content: 'hello',
      author,
      selectedText: 'Every Calculator You Need',
      anchor: createTextAnchor(map.text, start, start + 'Every Calculator You Need'.length),
    })

    const otherStart = map.text.indexOf('Need')
    const other = createComment({
      pageId: 'p:1',
      type: 'text',
      content: 'second',
      author,
      selectedText: 'Need',
      anchor: createTextAnchor(map.text, otherStart, otherStart + 'Need'.length),
    })

    const original = document.getElementById('quote')!.innerHTML
    paintHighlights([comment, other], DEFAULT_WEB_NOTES_SETTINGS, null, map)
    expect(document.querySelectorAll('[data-tbx-web-note]')).toHaveLength(0)

    paintHighlights([comment, other], DEFAULT_WEB_NOTES_SETTINGS, comment.id, map)
    expect(document.querySelectorAll('[data-tbx-web-note="active"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-tbx-web-note]')).toHaveLength(1)

    clearHighlights()
    const hovered = getDocumentTextMap()
    paintHighlights([comment, other], DEFAULT_WEB_NOTES_SETTINGS, null, hovered, comment.id)
    expect(document.querySelectorAll('[data-tbx-web-note]')).toHaveLength(0)
    expect(document.querySelectorAll('[data-tbx-web-note="active"]')).toHaveLength(0)
    paintHighlights([comment, other], DEFAULT_WEB_NOTES_SETTINGS, comment.id, hovered)
    expect(document.querySelectorAll('[data-tbx-web-note="active"]')).toHaveLength(1)

    expect(document.getElementById('quote')!.innerHTML).toBe(original)
    expect(document.querySelector('#quote [data-tbx-web-note]')).toBeNull()
    const layer = document.getElementById('tbx-web-notes-layer')!
    expect(layer.style.pointerEvents).toBe('none')
    expect(mapDocumentText().text).not.toContain('tbx')
    clearHighlights()
    expect(document.getElementById('tbx-web-notes-layer')).toBeNull()
  })

  it('reuses cached anchor resolution when the page text is unchanged', () => {
    document.body.innerHTML = '<p>Alpha beta gamma delta</p>'
    invalidateDocumentTextMap()
    const map = getDocumentTextMap()
    const start = map.text.indexOf('beta')
    const comment = createComment({
      pageId: 'p:1',
      type: 'text',
      content: 'note',
      author,
      selectedText: 'beta',
      anchor: createTextAnchor(map.text, start, start + 4),
    })
    const first = resolveComments([comment], DEFAULT_WEB_NOTES_SETTINGS, map)
    const second = resolveComments([comment], DEFAULT_WEB_NOTES_SETTINGS, map)
    expect(second[0]?.start).toBe(first[0]?.start)
    expect(rangeForComment(comment.id)?.toString()).toBe('beta')
  })
})
