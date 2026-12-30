/**
 * OPML (read and write) and FreeMind .mm (read only). Parsing uses the browser's DOMParser, so no
 * XML dependency is needed. DTDs and entity declarations are rejected before parsing: they are the
 * usual route for entity-expansion attacks, and no outline format needs them.
 */
import { createEmptyDocument, newId } from '../factory'
import { isSafeLinkUrl } from '../safety'
import { LIMITS } from '../limits'
import type { MindMapDocument, MindMapTopic } from '../types'

export type XmlFormat = 'opml' | 'freemind'

export type XmlImportResult =
  { ok: true; format: XmlFormat; document: MindMapDocument } | { ok: false; message: string }

/** True when the text starts like markup. JSON and YAML inputs never do. */
export function looksLikeXml(text: string): boolean {
  return text.trimStart().startsWith('<')
}

/** Returns a message when the text declares a DTD or entities. Checked before any parsing. */
export function rejectDtdOrEntities(text: string): string | null {
  if (/<!DOCTYPE/i.test(text) || /<!ENTITY/i.test(text)) {
    return 'This file declares a DTD or entities, which mind maps do not accept.'
  }
  return null
}

export function escapeXml(value: string): string {
  let out = ''
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0
    // Line breaks and tabs become references: a raw newline in an attribute reads back as a space.
    if (char === '\n') out += '&#10;'
    else if (char === '\r') out += '&#13;'
    else if (char === '\t') out += '&#9;'
    // XML 1.0 forbids the other control characters, even as numeric references.
    else if (code < 0x20) continue
    else
      out +=
        char === '&'
          ? '&amp;'
          : char === '<'
            ? '&lt;'
            : char === '>'
              ? '&gt;'
              : char === '"'
                ? '&quot;'
                : char === "'"
                  ? '&apos;'
                  : char
  }
  return out
}

/** Notes keep their line breaks; only line endings are normalised. */
function noteText(value: string | null | undefined): string {
  return (value ?? '').replace(/\r\n?/g, '\n').trim()
}

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value
}

function plainText(value: string | null | undefined, fallback: string): string {
  const cleaned = (value ?? '').replace(/\s+/g, ' ').trim()
  return cleaned === '' ? fallback : clip(cleaned, LIMITS.maxTopicTextLength)
}

interface Counter {
  count: number
}

function bumpOrFail(counter: Counter): string | null {
  counter.count += 1
  return counter.count > LIMITS.maxTopics
    ? `This outline has more than ${LIMITS.maxTopics} topics.`
    : null
}

/* ---------- OPML ---------- */

function opmlTopic(element: Element, counter: Counter): MindMapTopic | string {
  const limit = bumpOrFail(counter)
  if (limit) return limit
  const note = element.getAttribute('_note')
  const url = element.getAttribute('url')
  const children: MindMapTopic[] = []
  for (const child of Array.from(element.children)) {
    if (child.tagName !== 'outline') continue
    const result = opmlTopic(child, counter)
    if (typeof result === 'string') return result
    children.push(result)
  }
  const topic: MindMapTopic = {
    id: newId('t'),
    text: plainText(element.getAttribute('text') ?? element.getAttribute('title'), 'Untitled'),
    children,
  }
  const noteValue = noteText(note)
  if (noteValue) topic.notes = clip(noteValue, LIMITS.maxNotesLength)
  if (url && isSafeLinkUrl(url)) topic.link = { url }
  return topic
}

function readOpml(doc: Document): XmlImportResult {
  const body = doc.getElementsByTagName('body')[0]
  if (!body) return { ok: false, message: 'This OPML file has no body.' }
  const top = Array.from(body.children).filter((element) => element.tagName === 'outline')
  if (top.length === 0) return { ok: false, message: 'This OPML file has no outline items.' }
  const title = plainText(doc.getElementsByTagName('title')[0]?.textContent, 'Imported outline')
  const counter: Counter = { count: 0 }
  const topics: MindMapTopic[] = []
  for (const element of top) {
    const result = opmlTopic(element, counter)
    if (typeof result === 'string') return { ok: false, message: result }
    topics.push(result)
  }
  const root: MindMapTopic =
    topics.length === 1 ? topics[0] : { id: newId('t'), text: title, children: topics }
  const document = createEmptyDocument(title)
  document.root = root
  return { ok: true, format: 'opml', document }
}

export function exportOpml(document: MindMapDocument): string {
  const lines: string[] = []
  const emit = (topic: MindMapTopic, depth: number) => {
    const indent = '  '.repeat(depth + 2)
    const attributes = [`text="${escapeXml(topic.text)}"`]
    if (topic.notes) attributes.push(`_note="${escapeXml(topic.notes)}"`)
    if (topic.link && 'url' in topic.link) attributes.push(`url="${escapeXml(topic.link.url)}"`)
    if (topic.children.length === 0) {
      lines.push(`${indent}<outline ${attributes.join(' ')}/>`)
      return
    }
    lines.push(`${indent}<outline ${attributes.join(' ')}>`)
    topic.children.forEach((child) => emit(child, depth + 1))
    lines.push(`${indent}</outline>`)
  }
  emit(document.root, 0)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    `  <head><title>${escapeXml(document.title)}</title></head>`,
    '  <body>',
    ...lines,
    '  </body>',
    '</opml>',
    '',
  ].join('\n')
}

/* ---------- FreeMind (read only) ---------- */

function freemindTopic(element: Element, counter: Counter): MindMapTopic | string {
  const limit = bumpOrFail(counter)
  if (limit) return limit
  const children: MindMapTopic[] = []
  let notes: string | undefined
  for (const child of Array.from(element.children)) {
    if (child.tagName === 'richcontent' && child.getAttribute('TYPE') === 'NOTE') {
      // Text only: HTML inside the rich content is never interpreted.
      const text = noteText(child.textContent)
      if (text) notes = clip(text, LIMITS.maxNotesLength)
    } else if (child.tagName === 'node') {
      const result = freemindTopic(child, counter)
      if (typeof result === 'string') return result
      children.push(result)
    }
  }
  const topic: MindMapTopic = {
    id: newId('t'),
    text: plainText(element.getAttribute('TEXT'), 'Untitled'),
    children,
  }
  if (notes) topic.notes = notes
  const link = element.getAttribute('LINK')
  if (link && isSafeLinkUrl(link)) topic.link = { url: link }
  return topic
}

function readFreeMind(doc: Document): XmlImportResult {
  const map = doc.documentElement
  const rootNode = Array.from(map.children).find((element) => element.tagName === 'node')
  if (!rootNode) return { ok: false, message: 'This FreeMind file has no root node.' }
  const counter: Counter = { count: 0 }
  const result = freemindTopic(rootNode, counter)
  if (typeof result === 'string') return { ok: false, message: result }
  const document = createEmptyDocument(result.text)
  document.root = result
  return { ok: true, format: 'freemind', document }
}

/* ---------- Entry point ---------- */

/** Parses OPML or FreeMind text into a document. The caller still validates it as JSON. */
export function importXmlText(text: string): XmlImportResult {
  if (text.length > LIMITS.maxInputBytes)
    return { ok: false, message: 'This file is too large to open.' }
  const dtd = rejectDtdOrEntities(text)
  if (dtd) return { ok: false, message: dtd }
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0 || !doc.documentElement) {
    return { ok: false, message: 'This file is not well-formed XML.' }
  }
  const root = doc.documentElement.tagName.toLowerCase()
  if (root === 'opml') return readOpml(doc)
  if (root === 'map') return readFreeMind(doc)
  return { ok: false, message: 'Only OPML and FreeMind (.mm) files can be read here.' }
}
