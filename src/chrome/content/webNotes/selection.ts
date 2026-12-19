import { WEB_NOTES_HOST_ID, WEB_NOTES_MAX_SELECTION, WEB_NOTES_MIN_SELECTION } from '@/core/webNotes/constants'
import { createTextAnchor, resolveTextQuote } from '@/core/webNotes/anchors'
import { stampFrameAnchor } from '@/core/webNotes/frames'
import { clip, normalizeQuote } from '@/core/webNotes/text'
import type { WebNoteAnchor } from '@/core/webNotes/types'

import { mapDocumentText, offsetsFromRange, rangeFromOffsets, xpathFor } from './domText'
import { isProgrammaticCommentSelection } from './highlights'

const SKIP_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export interface CapturedSelection {
  text: string
  rect: { left: number; top: number; width: number; height: number }
  anchor: WebNoteAnchor
  range: Range | null
}

export function measureLiveRange(range: Range): { left: number; top: number; width: number; height: number } | null {
  if (!range.startContainer.isConnected || !range.endContainer.isConnected) return null
  return measureRangeRect(range)
}

function measureRangeRect(range: Range): { left: number; top: number; width: number; height: number } | null {
  if (typeof range.getBoundingClientRect === 'function') {
    const bounding = range.getBoundingClientRect()
    if (bounding.width >= 1 || bounding.height >= 1) {
      return { left: bounding.left, top: bounding.top, width: bounding.width, height: bounding.height }
    }
  }
  if (typeof range.getClientRects === 'function') {
    const first = [...range.getClientRects()].find((item) => item.width >= 1 || item.height >= 1)
    if (first) {
      return { left: first.left, top: first.top, width: first.width, height: first.height }
    }
  }
  return null
}

export function captureSelection(): CapturedSelection | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
  if (isProgrammaticCommentSelection()) return null
  const live = selection.getRangeAt(0)
  const range = live.cloneRange()
  const ancestor =
    range.commonAncestorContainer instanceof Element
      ? range.commonAncestorContainer
      : range.commonAncestorContainer.parentElement
  if (ancestor?.closest(`input, textarea, [contenteditable="true"], #${WEB_NOTES_HOST_ID}`)) return null
  if (ancestor && SKIP_TAGS.has(ancestor.tagName)) return null
  const text = normalizeQuote(selection.toString())
  if (text.length < WEB_NOTES_MIN_SELECTION || text.length > WEB_NOTES_MAX_SELECTION) return null
  const rect = measureRangeRect(live)
  if (!rect) return null
  const map = mapDocumentText()
  const offsets = offsetsFromRange(map, range)
  const anchor = offsets
    ? createTextAnchor(map.text, offsets.start, offsets.end, {
        xpath: xpathFor(range.startContainer),
        elementTag: ancestor?.tagName.toLowerCase(),
      })
    : {
        type: 'text' as const,
        exactText: text,
        xpath: xpathFor(range.startContainer),
      }
  return {
    text: clip(text, 400),
    rect,
    anchor: stampFrameAnchor(anchor),
    range,
  }
}

export function captureSelectionFromText(
  rawText: string,
  fallbackPoint: { x: number; y: number },
): CapturedSelection | null {
  const text = normalizeQuote(rawText)
  if (text.length < WEB_NOTES_MIN_SELECTION) return null
  const map = mapDocumentText()
  const match = resolveTextQuote(map.text, { exactText: text })
  if (match) {
    const range = rangeFromOffsets(map, match.start, match.end)
    const rect = range ? measureRangeRect(range) : null
    const container = range?.startContainer
    const element = container instanceof Element ? container : container?.parentElement
    return {
      text: clip(text, 400),
      rect: rect ?? { left: fallbackPoint.x, top: fallbackPoint.y, width: 24, height: 20 },
      anchor: stampFrameAnchor(
        createTextAnchor(map.text, match.start, match.end, {
          xpath: container ? xpathFor(container) : undefined,
          elementTag: element?.tagName.toLowerCase(),
        }),
      ),
      range: range ?? null,
    }
  }
  return {
    text: clip(text, 400),
    rect: { left: fallbackPoint.x, top: fallbackPoint.y, width: 24, height: 20 },
    anchor: stampFrameAnchor({
      type: 'text',
      exactText: text,
    }),
    range: null,
  }
}

export function captureLocation(point: { x: number; y: number }): WebNoteAnchor {
  const target = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(point.x, point.y) : null
  return stampFrameAnchor({
    type: 'location',
    documentX: point.x + window.scrollX,
    documentY: point.y + window.scrollY,
    xpath: target ? xpathFor(target) : '',
    elementTag: target?.tagName.toLowerCase(),
    confidence: 1,
  })
}
