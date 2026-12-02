import { describe, expect, it } from 'vitest'

import {
  addReply,
  createComment,
  editComment,
  filterComments,
  moveComments,
  purgeExpiredDeletes,
  searchComments,
  setCommentPinned,
  setCommentStatus,
  softDeleteComment,
  summarizeComments,
  undoDeleteComment,
} from '@/core/webNotes/comments'

const author = { id: 'local', name: 'You', initials: 'Y' }

function comment(partial: Partial<Parameters<typeof createComment>[0]> = {}) {
  return createComment({ author, pageId: 'p:1', type: 'text', content: 'Note', ...partial })
}

describe('comment manager', () => {
  it('creates, edits, resolves, reopens and pins', () => {
    let item = comment({ content: 'Remember Vue' })
    item = editComment(item, 'Remember Vue and Svelte')
    expect(item.content).toBe('Remember Vue and Svelte')
    item = setCommentStatus(item, 'resolved')
    expect(item.status).toBe('resolved')
    item = setCommentStatus(item, 'open')
    item = setCommentPinned(item, true)
    expect(item.isPinned).toBe(true)
  })

  it('soft-deletes with undo', () => {
    const item = softDeleteComment(comment({ content: 'temp' }))
    expect(item.isDeleted).toBe(true)
    expect(undoDeleteComment(item).isDeleted).toBe(false)
  })

  it('stores replies on the parent', () => {
    const item = addReply(comment({ content: 'parent' }), 'child', author)
    expect(item.replies).toHaveLength(1)
    expect(item.replies[0]?.content).toBe('child')
  })

  it('filters and searches without mixing types', () => {
    const items = [
      comment({ content: 'React quote', selectedText: 'React is a library', type: 'text' }),
      { ...comment({ content: 'Pinned note', type: 'location' }), isPinned: true },
      { ...comment({ content: 'Done', type: 'text' }), status: 'resolved' as const },
    ]
    expect(filterComments(items, 'open')).toHaveLength(2)
    expect(filterComments(items, 'notes')).toHaveLength(1)
    expect(searchComments(items, 'react')[0]?.content).toBe('React quote')
    const summary = summarizeComments(items)
    expect(summary.total).toBe(3)
    expect(summary.resolved).toBe(1)
    expect(summary.pinned).toBe(1)
  })

  it('moves comments to another page id without auto-merging unrelated records', () => {
    const moved = moveComments([comment({ content: 'Keep' })], 'p:other')
    expect(moved[0]?.pageId).toBe('p:other')
  })

  it('filters by tags and keeps domain notes separate from text comments', () => {
    const items = [
      { ...comment({ content: 'Tagged', tags: ['Bug'] }), tags: ['Bug'] },
      comment({ content: 'Domain', type: 'general' }),
    ]
    expect(filterComments(items, 'all', '', ['Bug'])).toHaveLength(1)
    expect(filterComments(items, 'notes')).toHaveLength(1)
    expect(filterComments(items, 'comments')).toHaveLength(1)
  })

  it('hard-deletes comments after the undo window', () => {
    const deleted = { ...softDeleteComment(comment({ content: 'gone' })), deletedAt: 1 }
    expect(purgeExpiredDeletes([deleted], 20_000, 8000)).toHaveLength(0)
    expect(purgeExpiredDeletes([deleted], 2000, 8000)).toHaveLength(1)
  })
})
