import { describe, expect, it } from 'vitest'

import { mapDocumentText } from '@/chrome/content/webNotes/domText'
import { hitResolvedComment, invalidateDocumentTextMap, resolveComments } from '@/chrome/content/webNotes/highlights'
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
})
