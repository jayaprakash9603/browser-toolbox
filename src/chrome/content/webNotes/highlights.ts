import { WEB_NOTES_HOST_ID } from '@/core/webNotes/constants'
import { needsReattach, resolveTextQuote } from '@/core/webNotes/anchors'
import type { ResolvedAnchor, WebNoteComment, WebNoteSettings } from '@/core/webNotes/types'

import { mapDocumentText, rangeFromOffsets, type DocumentTextMap } from './domText'

const STYLE_ID = 'tbx-web-notes-highlight-style'
const HIGHLIGHT_NAME = 'tbx-web-notes'
const ACTIVE_NAME = 'tbx-web-notes-active'
const FALLBACK_ATTR = 'data-tbx-web-note'

let cachedMap: DocumentTextMap | null = null

export function invalidateDocumentTextMap(): void {
  cachedMap = null
}

export function getDocumentTextMap(): DocumentTextMap {
  cachedMap ??= mapDocumentText()
  return cachedMap
}

function supportsCssHighlights(): boolean {
  return typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight === 'function'
}

export function ensureHighlightStyles(settings: WebNoteSettings): void {
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!style) {
    style = document.createElement('style')
    style.id = STYLE_ID
    ;(document.head ?? document.documentElement).appendChild(style)
  }
  const color = settings.highlightColor
  const opacity = settings.highlightOpacity
  style.textContent = `
    ::highlight(${HIGHLIGHT_NAME}) { background-color: color-mix(in srgb, ${color} ${Math.round(opacity * 100)}%, transparent); }
    ::highlight(${ACTIVE_NAME}) { background-color: color-mix(in srgb, #185ABD 35%, transparent); }
    [${FALLBACK_ATTR}] { background-color: color-mix(in srgb, ${color} ${Math.round(opacity * 100)}%, transparent); border-radius: 2px; }
    [${FALLBACK_ATTR}="active"] { background-color: color-mix(in srgb, #185ABD 35%, transparent); }
  `
}

export function clearHighlights(): void {
  if (supportsCssHighlights()) {
    CSS.highlights.delete(HIGHLIGHT_NAME)
    CSS.highlights.delete(ACTIVE_NAME)
  }
  const hadFallback = document.querySelector(`[${FALLBACK_ATTR}]`)
  document.querySelectorAll(`[${FALLBACK_ATTR}]`).forEach((node) => {
    const parent = node.parentNode
    if (!parent) return
    parent.replaceChild(document.createTextNode(node.textContent ?? ''), node)
    parent.normalize()
  })
  if (hadFallback) invalidateDocumentTextMap()
}

export function resolveComments(
  comments: WebNoteComment[],
  settings: WebNoteSettings,
  map: DocumentTextMap = getDocumentTextMap(),
): ResolvedAnchor[] {
  const resolved: ResolvedAnchor[] = []
  for (const comment of comments) {
    if (comment.isDeleted) continue
    if (comment.status === 'resolved' && settings.hideResolvedHighlights) continue
    if (comment.type === 'location' && comment.anchor?.type === 'location') {
      resolved.push({
        commentId: comment.id,
        confidence: 1,
        needsReattach: false,
        rects: [],
        documentX: comment.anchor.documentX,
        documentY: comment.anchor.documentY,
      })
      continue
    }
    if (!comment.anchor?.exactText && !comment.selectedText) continue
    const match = resolveTextQuote(map.text, {
      exactText: comment.anchor?.exactText ?? comment.selectedText,
      prefix: comment.anchor?.prefix,
      suffix: comment.anchor?.suffix,
      startOffset: comment.anchor?.startOffset,
      endOffset: comment.anchor?.endOffset,
    })
    if (!match) {
      resolved.push({ commentId: comment.id, confidence: 0, needsReattach: true, rects: [] })
      continue
    }
    const range = rangeFromOffsets(map, match.start, match.end)
    const clientRects = range && typeof range.getClientRects === 'function' ? range.getClientRects() : null
    const rects = clientRects
      ? [...clientRects].map((rect) => ({
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        }))
      : []
    resolved.push({
      commentId: comment.id,
      confidence: match.confidence,
      needsReattach: needsReattach(match.confidence, true),
      rects,
      start: match.start,
      end: match.end,
    })
  }
  return resolved
}

function shouldPaintComment(commentId: string, activeId?: string | null, hoverId?: string | null): boolean {
  return Boolean((activeId && commentId === activeId) || (hoverId && commentId === hoverId))
}

export function paintHighlights(
  comments: WebNoteComment[],
  settings: WebNoteSettings,
  activeId?: string | null,
  map: DocumentTextMap = getDocumentTextMap(),
  hoverId?: string | null,
): ResolvedAnchor[] {
  ensureHighlightStyles(settings)
  clearHighlights()
  const resolved = resolveComments(comments, settings, map)
  if (supportsCssHighlights()) {
    const base = new Highlight()
    const active = new Highlight()
    for (const item of resolved) {
      if (item.needsReattach || item.start == null || item.end == null) continue
      if (!shouldPaintComment(item.commentId, activeId, hoverId)) continue
      const range = rangeFromOffsets(map, item.start, item.end)
      if (!range) continue
      if (activeId && item.commentId === activeId) active.add(range)
      else base.add(range)
    }
    CSS.highlights.set(HIGHLIGHT_NAME, base)
    CSS.highlights.set(ACTIVE_NAME, active)
    return resolved
  }

  for (const item of resolved) {
    if (item.needsReattach || item.start == null || item.end == null) continue
    if (!shouldPaintComment(item.commentId, activeId, hoverId)) continue
    const range = rangeFromOffsets(map, item.start, item.end)
    if (!range || range.collapsed) continue
    const mark = document.createElement('span')
    mark.setAttribute(FALLBACK_ATTR, item.commentId === activeId ? 'active' : item.commentId)
    try {
      range.surroundContents(mark)
    } catch {
      /* overlapping fallback wraps are skipped */
    }
  }
  void WEB_NOTES_HOST_ID
  return resolved
}

export function scrollRangeIntoView(comment: WebNoteComment, map: DocumentTextMap = getDocumentTextMap()): boolean {
  const match = resolveTextQuote(map.text, {
    exactText: comment.anchor?.exactText ?? comment.selectedText,
    prefix: comment.anchor?.prefix,
    suffix: comment.anchor?.suffix,
  })
  if (!match) {
    if (comment.anchor?.documentY != null) {
      window.scrollTo({ top: Math.max(0, comment.anchor.documentY - 120), behavior: 'smooth' })
      return true
    }
    return false
  }
  const range = rangeFromOffsets(map, match.start, match.end)
  range?.startContainer.parentElement?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  return Boolean(range)
}

export function hitResolvedComment(resolved: ResolvedAnchor[], x: number, y: number): string | null {
  for (const item of resolved) {
    if (item.rects.some((rect) => x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height)) {
      return item.commentId
    }
  }
  return null
}
