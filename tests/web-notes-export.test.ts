import { describe, expect, it } from 'vitest'

import { commentsToCsv, parseExportPayload } from '@/core/webNotes/export'
import { createComment } from '@/core/webNotes/comments'
import type { WebNotePageRecord } from '@/core/webNotes/types'

const author = { id: 'local', name: 'You', initials: 'Y' }

describe('web notes import/export', () => {
  it('round-trips a valid JSON export', () => {
    const comment = createComment({ pageId: 'p:1', type: 'text', content: 'Keep', author, selectedText: 'quote' })
    const payload = {
      version: 1 as const,
      exportedAt: 1,
      pages: [
        {
          page: {
            id: 'p:1',
            normalizedUrl: 'https://example.com/a',
            originalUrl: 'https://example.com/a',
            origin: 'https://example.com',
            hostname: 'example.com',
            pathname: '/a',
            title: 'A',
            createdAt: 1,
            updatedAt: 1,
            scope: 'page' as const,
          },
          comments: [comment],
        } satisfies WebNotePageRecord,
      ],
    }
    const parsed = parseExportPayload(JSON.stringify(payload))
    expect(parsed?.pages[0]?.comments[0]?.content).toBe('Keep')
    const csv = commentsToCsv(payload.pages)
    expect(csv).toContain('Keep')
    expect(csv).toContain('quote')
  })
})
