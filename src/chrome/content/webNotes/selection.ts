import { WEB_NOTES_MIN_SELECTION } from '@/core/webNotes/constants'
import { createTextAnchor } from '@/core/webNotes/anchors'
import { clip, normalizeQuote } from '@/core/webNotes/text'
import type { WebNoteAnchor } from '@/core/webNotes/types'

import { mapDocumentText, offsetsFromRange, xpathFor } from './domText'

const SKIP_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export interface CapturedSelection {
  text: string
  rect: { left: number; top: number; width: number; height: number }
  anchor: WebNoteAnchor
}

export function captureSelection(): CapturedSelection | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  const ancestor = range.commonAncestorContainer instanceof Element
    ? range.commonAncestorContainer
    : range.commonAncestorContainer.parentElement
  if (ancestor?.closest('input, textarea, [contenteditable="true"]')) return null
  if (ancestor && SKIP_TAGS.has(ancestor.tagName)) return null
  const text = normalizeQuote(selection.toString())
  if (text.length < WEB_NOTES_MIN_SELECTION) return null
  const rect = range.getBoundingClientRect()
  if (rect.width < 2 && rect.height < 2) return null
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
    rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    anchor,
  }
}

export function captureLocation(point: { x: number; y: number }): WebNoteAnchor {
  const target = document.elementFromPoint(point.x, point.y)
  return {
    type: 'location',
    documentX: point.x + window.scrollX,
    documentY: point.y + window.scrollY,
    xpath: target ? xpathFor(target) : '',
    elementTag: target?.tagName.toLowerCase(),
    confidence: 1,
  }
}
