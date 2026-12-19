import { createId } from './id'
import type {
  WebNoteChecklistItem,
  WebNoteComment,
  WebNoteFilter,
  WebNoteReply,
  WebNoteSummary,
  WebNoteType,
} from './types'

export function isLiveComment(comment: WebNoteComment, now = Date.now(), undoMs = 8000): boolean {
  if (!comment.isDeleted) return true
  if (comment.deletedAt == null) return false
  return now - comment.deletedAt < undoMs
}

export function visibleComments(comments: WebNoteComment[], now = Date.now(), undoMs = 8000): WebNoteComment[] {
  return comments.filter((comment) => !comment.isDeleted || isLiveComment(comment, now, undoMs)).filter((comment) => !comment.isDeleted)
}

export function summarizeComments(comments: WebNoteComment[]): WebNoteSummary {
  const live = comments.filter((comment) => !comment.isDeleted)
  return {
    total: live.length,
    open: live.filter((comment) => comment.status === 'open').length,
    resolved: live.filter((comment) => comment.status === 'resolved').length,
    pinned: live.filter((comment) => comment.isPinned).length,
    notes: live.filter((comment) => comment.type === 'location' || comment.type === 'general').length,
    comments: live.filter((comment) => comment.type === 'text').length,
    needsReattach: live.filter((comment) => comment.needsReattach).length,
  }
}

export function matchesFilter(comment: WebNoteComment, filter: WebNoteFilter): boolean {
  if (comment.isDeleted) return false
  if (filter === 'all') return true
  if (filter === 'open') return comment.status === 'open'
  if (filter === 'resolved') return comment.status === 'resolved'
  if (filter === 'pinned') return comment.isPinned
  if (filter === 'notes') return comment.type !== 'text'
  return comment.type === 'text'
}

export function searchComments(comments: WebNoteComment[], query: string, extra?: { pageTitle?: string }): WebNoteComment[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return comments.filter((comment) => !comment.isDeleted)
  return comments.filter((comment) => {
    if (comment.isDeleted) return false
    const haystack = [
      comment.content,
      comment.selectedText ?? '',
      comment.author.name,
      comment.tags.join(' '),
      extra?.pageTitle ?? '',
      ...comment.replies.map((reply) => reply.content),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(needle)
  })
}

export function filterComments(
  comments: WebNoteComment[],
  filter: WebNoteFilter,
  query = '',
  tags: string[] = [],
): WebNoteComment[] {
  return searchComments(comments, query).filter((comment) => {
    if (!matchesFilter(comment, filter)) return false
    if (tags.length === 0) return true
    return tags.every((tag) => comment.tags.includes(tag))
  })
}

export function createComment(input: {
  pageId: string
  type: WebNoteType
  content: string
  author: WebNoteComment['author']
  selectedText?: string
  anchor?: WebNoteComment['anchor']
  tags?: string[]
  color?: string
  now?: number
}): WebNoteComment {
  const now = input.now ?? Date.now()
  return {
    id: createId('c'),
    pageId: input.pageId,
    type: input.type,
    content: input.content.trim(),
    selectedText: input.selectedText,
    anchor: input.anchor,
    author: input.author,
    createdAt: now,
    updatedAt: now,
    status: 'open',
    isPinned: false,
    tags: input.tags ?? [],
    replies: [],
    isDeleted: false,
    needsReattach: false,
    color: input.color,
    version: 1,
  }
}

export function editComment(comment: WebNoteComment, content: string, now = Date.now()): WebNoteComment {
  return { ...comment, content: content.trim(), updatedAt: now, version: comment.version + 1 }
}

export function setCommentStatus(comment: WebNoteComment, status: WebNoteComment['status'], now = Date.now()): WebNoteComment {
  return { ...comment, status, updatedAt: now, version: comment.version + 1 }
}

export function setCommentPinned(comment: WebNoteComment, isPinned: boolean, now = Date.now()): WebNoteComment {
  return { ...comment, isPinned, updatedAt: now, version: comment.version + 1 }
}

export function setCommentTags(comment: WebNoteComment, tags: string[], now = Date.now()): WebNoteComment {
  return { ...comment, tags: [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))], updatedAt: now, version: comment.version + 1 }
}

export function setCommentColor(comment: WebNoteComment, color: string | undefined, now = Date.now()): WebNoteComment {
  return { ...comment, color, updatedAt: now, version: comment.version + 1 }
}

export function setCommentChecklist(
  comment: WebNoteComment,
  checklist: WebNoteChecklistItem[],
  now = Date.now(),
): WebNoteComment {
  return { ...comment, checklist, updatedAt: now, version: comment.version + 1 }
}

export function softDeleteComment(comment: WebNoteComment, now = Date.now()): WebNoteComment {
  return { ...comment, isDeleted: true, deletedAt: now, updatedAt: now, version: comment.version + 1 }
}

export function undoDeleteComment(comment: WebNoteComment, now = Date.now()): WebNoteComment {
  return { ...comment, isDeleted: false, deletedAt: undefined, updatedAt: now, version: comment.version + 1 }
}

export function addReply(comment: WebNoteComment, content: string, author: WebNoteComment['author'], now = Date.now()): WebNoteComment {
  const reply: WebNoteReply = {
    id: createId('r'),
    content: content.trim(),
    author,
    createdAt: now,
    updatedAt: now,
  }
  return { ...comment, replies: [...comment.replies, reply], updatedAt: now, version: comment.version + 1 }
}

export function replaceComment(list: WebNoteComment[], next: WebNoteComment): WebNoteComment[] {
  const index = list.findIndex((item) => item.id === next.id)
  if (index < 0) return [...list, next]
  const copy = [...list]
  copy[index] = next
  return copy
}

export function purgeExpiredDeletes(comments: WebNoteComment[], now = Date.now(), undoMs = 8000): WebNoteComment[] {
  return comments.filter((comment) => {
    if (!comment.isDeleted) return true
    if (comment.deletedAt == null) return false
    return now - comment.deletedAt < undoMs
  })
}

export function moveComments(comments: WebNoteComment[], toPageId: string, now = Date.now()): WebNoteComment[] {
  return comments.map((comment) =>
    comment.isDeleted ? comment : { ...comment, pageId: toPageId, updatedAt: now, version: comment.version + 1 },
  )
}
