import { WEB_NOTES_HOST_ID } from '@/core/webNotes/constants'
import { needsReattach, resolveTextQuote } from '@/core/webNotes/anchors'
import type { ResolvedAnchor, TextQuoteMatch, WebNoteComment, WebNoteSettings } from '@/core/webNotes/types'

import { mapDocumentText, rangeFromOffsets, WEB_NOTES_LAYER_ID, type DocumentTextMap } from './domText'

export const HIGHLIGHT_STYLE_ID = 'tbx-web-notes-highlight-style'
const HIGHLIGHT_NAME = 'tbx-web-notes'
const ACTIVE_NAME = 'tbx-web-notes-active'
const FALLBACK_ATTR = 'data-tbx-web-note'
const ACTIVE_ACCENT = '#7a50dc'

type Rect = ResolvedAnchor['rects'][number]

let cachedMap: DocumentTextMap | null = null
const ranges = new Map<string, Range>()
let resolutionCache = new Map<
  string,
  { map: DocumentTextMap; key: string; match: TextQuoteMatch | null; range: Range | null }
>()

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

/** True for nodes Web Notes itself owns; page mutations inside them must not trigger re-anchoring. */
export function isWebNotesOwnedNode(node: Node | null): boolean {
  const element = node instanceof Element ? node : node?.parentElement
  if (!element) return false
  return Boolean(element.closest(`#${WEB_NOTES_HOST_ID}, #${WEB_NOTES_LAYER_ID}, #${HIGHLIGHT_STYLE_ID}`))
}

export function ensureHighlightStyles(settings: WebNoteSettings): void {
  let style = document.getElementById(HIGHLIGHT_STYLE_ID) as HTMLStyleElement | null
  if (!style) {
    style = document.createElement('style')
    style.id = HIGHLIGHT_STYLE_ID
    ;(document.head ?? document.documentElement).appendChild(style)
  }
  const opacity = Math.round(settings.highlightOpacity * 100)
  const tint = `color-mix(in srgb, ${settings.highlightColor} ${Math.min(opacity, 55)}%, transparent)`
  const activeFill = `color-mix(in srgb, ${settings.highlightColor} ${Math.min(opacity, 75)}%, transparent)`
  const css = `
    ::highlight(${HIGHLIGHT_NAME}) { background-color: ${tint}; color: inherit; }
    ::highlight(${ACTIVE_NAME}) { background-color: ${activeFill}; color: inherit; box-decoration-break: clone; text-decoration: underline 2px ${ACTIVE_ACCENT}; text-underline-offset: 3px; }
    #${WEB_NOTES_LAYER_ID} [${FALLBACK_ATTR}] > i { position: absolute; display: block; border-radius: 2px; background: ${tint}; pointer-events: none; }
    #${WEB_NOTES_LAYER_ID} [${FALLBACK_ATTR}="active"] > i { background: ${activeFill}; box-shadow: inset 0 -2px ${ACTIVE_ACCENT}; }
  `
  if (style.textContent !== css) style.textContent = css
}

function fallbackLayer(create: boolean): HTMLElement | null {
  let layer = document.getElementById(WEB_NOTES_LAYER_ID)
  if (!layer && create) {
    layer = document.createElement('div')
    layer.id = WEB_NOTES_LAYER_ID
    layer.setAttribute('aria-hidden', 'true')
    layer.style.cssText =
      'all:initial;position:absolute;left:0;top:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2147483643'
    ;(document.documentElement ?? document.body).appendChild(layer)
  }
  return layer
}

export function clearHighlights(): void {
  if (supportsCssHighlights()) {
    CSS.highlights.delete(HIGHLIGHT_NAME)
    CSS.highlights.delete(ACTIVE_NAME)
  }
  fallbackLayer(false)?.remove()
}

/** Client rects of the text inside a range only, so element boxes never widen hover targets. */
export function textRectsForRange(range: Range): Rect[] {
  const rects: Rect[] = []
  const push = (list: DOMRectList | DOMRect[] | null | undefined) => {
    for (const rect of list ?? []) {
      if (rect.width < 1 || rect.height < 1) continue
      rects.push({ left: rect.left, top: rect.top, width: rect.width, height: rect.height })
    }
  }
  const root = range.commonAncestorContainer
  if (root instanceof Text) {
    push(typeof range.getClientRects === 'function' ? range.getClientRects() : null)
    return rects
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const piece = document.createRange()
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (!range.intersectsNode(node) || !node.data.trim()) continue
    piece.setStart(node, node === range.startContainer ? range.startOffset : 0)
    piece.setEnd(node, node === range.endContainer ? range.endOffset : node.length)
    if (piece.collapsed) continue
    push(typeof piece.getClientRects === 'function' ? piece.getClientRects() : null)
  }
  return rects
}

export function resolveComments(
  comments: WebNoteComment[],
  settings: WebNoteSettings,
  map: DocumentTextMap = getDocumentTextMap(),
): ResolvedAnchor[] {
  const resolved: ResolvedAnchor[] = []
  const nextCache: typeof resolutionCache = new Map()
  ranges.clear()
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
    const quote = {
      exactText: comment.anchor?.exactText ?? comment.selectedText,
      prefix: comment.anchor?.prefix,
      suffix: comment.anchor?.suffix,
      startOffset: comment.anchor?.startOffset,
      endOffset: comment.anchor?.endOffset,
    }
    const key = JSON.stringify(quote)
    const cached = resolutionCache.get(comment.id)
    const reuse = cached && cached.map === map && cached.key === key
    const match = reuse ? cached.match : resolveTextQuote(map.text, quote)
    const range = reuse ? cached.range : match ? rangeFromOffsets(map, match.start, match.end) : null
    nextCache.set(comment.id, { map, key, match, range })
    if (!match) {
      resolved.push({ commentId: comment.id, confidence: 0, needsReattach: true, rects: [] })
      continue
    }
    if (range) ranges.set(comment.id, range)
    resolved.push({
      commentId: comment.id,
      confidence: match.confidence,
      needsReattach: needsReattach(match.confidence, true),
      rects: range ? textRectsForRange(range) : [],
      start: match.start,
      end: match.end,
    })
  }
  resolutionCache = nextCache
  return resolved
}

/** Re-measures cached anchor ranges after scrolling or layout changes without re-resolving any quote. */
export function refreshResolvedRects(resolved: ResolvedAnchor[]): void {
  for (const item of resolved) {
    const range = ranges.get(item.commentId)
    if (range) item.rects = textRectsForRange(range)
  }
}

export function rangeForComment(commentId: string): Range | null {
  return ranges.get(commentId) ?? null
}

function shouldPaintComment(commentId: string, activeId?: string | null): boolean {
  return Boolean(activeId && commentId === activeId)
}

/** Paints only the hovered and active comments from already-resolved ranges. */
export function paintResolved(
  resolved: ResolvedAnchor[],
  settings: WebNoteSettings,
  activeId?: string | null,
  _hoverId?: string | null,
): void {
  ensureHighlightStyles(settings)
  void _hoverId
  const targets = resolved.filter(
    (item) => !item.needsReattach && ranges.has(item.commentId) && shouldPaintComment(item.commentId, activeId),
  )
  if (supportsCssHighlights()) {
    const base = new Highlight()
    const active = new Highlight()
    for (const item of targets) {
      const range = ranges.get(item.commentId)!
      if (activeId && item.commentId === activeId) active.add(range)
      else base.add(range)
    }
    CSS.highlights.set(HIGHLIGHT_NAME, base)
    CSS.highlights.set(ACTIVE_NAME, active)
    return
  }

  fallbackLayer(false)?.remove()
  if (targets.length === 0) return
  const layer = fallbackLayer(true)!
  for (const item of targets) {
    const group = document.createElement('div')
    group.setAttribute(FALLBACK_ATTR, activeId && item.commentId === activeId ? 'active' : item.commentId)
    for (const rect of textRectsForRange(ranges.get(item.commentId)!)) {
      const box = document.createElement('i')
      box.style.left = `${rect.left + window.scrollX}px`
      box.style.top = `${rect.top + window.scrollY}px`
      box.style.width = `${rect.width}px`
      box.style.height = `${rect.height}px`
      group.appendChild(box)
    }
    layer.appendChild(group)
  }
}

export function paintHighlights(
  comments: WebNoteComment[],
  settings: WebNoteSettings,
  activeId?: string | null,
  map: DocumentTextMap = getDocumentTextMap(),
  hoverId?: string | null,
): ResolvedAnchor[] {
  const resolved = resolveComments(comments, settings, map)
  paintResolved(resolved, settings, activeId, hoverId)
  return resolved
}

export function scrollRangeIntoView(comment: WebNoteComment): boolean {
  const range = ranges.get(comment.id)
  if (range && !range.collapsed) {
    const rect = typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null
    const element = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement
    if (rect && (rect.top < 64 || rect.bottom > window.innerHeight - 64)) {
      element?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    return true
  }
  if (comment.anchor?.documentY != null) {
    window.scrollTo({ top: Math.max(0, comment.anchor.documentY - 120), behavior: 'smooth' })
    return true
  }
  return false
}

export function hitResolvedComment(resolved: ResolvedAnchor[], x: number, y: number): string | null {
  for (const item of resolved) {
    if (item.rects.some((rect) => x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height)) {
      return item.commentId
    }
  }
  return null
}
