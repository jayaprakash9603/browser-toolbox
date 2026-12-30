/**
 * Small Markdown subset for topic notes. It produces a plain data tree, never HTML strings, so the
 * renderer can only create text nodes and whitelisted elements. Unsafe link targets degrade to
 * plain text. Input beyond MAX_SOURCE_CHARS is cut off with a visible marker.
 */
import { isSafeLinkUrl } from './safety'

export const MAX_SOURCE_CHARS = 20_000
export const MAX_QUOTE_DEPTH = 4

export type Inline =
  | { type: 'text'; value: string }
  | { type: 'strong'; value: string }
  | { type: 'em'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; href: string; label: string }

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; inlines: Inline[] }
  | { type: 'paragraph'; inlines: Inline[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'code'; value: string }

// The link target allows one level of balanced parentheses, so `javascript:alert(1)` is matched whole and rejected.
const INLINE_PATTERN =
  /`([^`\n]+)`|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]\n]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g

/** Splits one line of inline Markdown into typed runs. Unmatched markers stay literal text. */
export function parseInline(source: string): Inline[] {
  const runs: Inline[] = []
  let cursor = 0
  for (const match of source.matchAll(INLINE_PATTERN)) {
    const start = match.index ?? 0
    if (start > cursor) runs.push({ type: 'text', value: source.slice(cursor, start) })
    cursor = start + match[0].length
    const [, code, bold, boldUnderscore, em, emUnderscore, label, href] = match
    if (code !== undefined) runs.push({ type: 'code', value: code })
    else if (bold !== undefined) runs.push({ type: 'strong', value: bold })
    else if (boldUnderscore !== undefined) runs.push({ type: 'strong', value: boldUnderscore })
    else if (em !== undefined) runs.push({ type: 'em', value: em })
    else if (emUnderscore !== undefined) runs.push({ type: 'em', value: emUnderscore })
    else if (label !== undefined && href !== undefined) {
      if (isSafeLinkUrl(href)) runs.push({ type: 'link', href, label })
      else runs.push({ type: 'text', value: label })
    }
  }
  if (cursor < source.length) runs.push({ type: 'text', value: source.slice(cursor) })
  return runs
}

const HEADING = /^(#{1,3})\s+(.*)$/
const UNORDERED = /^\s*[-*+]\s+(.*)$/
const ORDERED = /^\s*\d+[.)]\s+(.*)$/
const QUOTE = /^>\s?(.*)$/

function parseBlocks(lines: string[], depth: number): Block[] {
  const blocks: Block[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (line.trim() === '') {
      index += 1
      continue
    }

    if (line.startsWith('```')) {
      const body: string[] = []
      index += 1
      while (index < lines.length && !lines[index].startsWith('```')) {
        body.push(lines[index])
        index += 1
      }
      index += 1 // closing fence, or end of input
      blocks.push({ type: 'code', value: body.join('\n') })
      continue
    }

    const heading = HEADING.exec(line)
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3,
        inlines: parseInline(heading[2]),
      })
      index += 1
      continue
    }

    if (QUOTE.test(line)) {
      const body: string[] = []
      while (index < lines.length && QUOTE.test(lines[index])) {
        body.push(QUOTE.exec(lines[index])?.[1] ?? '')
        index += 1
      }
      blocks.push({
        type: 'quote',
        blocks:
          depth + 1 > MAX_QUOTE_DEPTH
            ? [{ type: 'paragraph', inlines: parseInline(body.join(' ')) }]
            : parseBlocks(body, depth + 1),
      })
      continue
    }

    const bullet = UNORDERED.test(line) || ORDERED.test(line)
    if (bullet) {
      const ordered = !UNORDERED.test(line)
      const items: Inline[][] = []
      while (index < lines.length) {
        const match = (ordered ? ORDERED : UNORDERED).exec(lines[index])
        if (!match) break
        items.push(parseInline(match[1]))
        index += 1
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }

    const paragraph: string[] = []
    while (
      index < lines.length &&
      lines[index].trim() !== '' &&
      !lines[index].startsWith('```') &&
      !HEADING.test(lines[index]) &&
      !QUOTE.test(lines[index]) &&
      !UNORDERED.test(lines[index]) &&
      !ORDERED.test(lines[index])
    ) {
      paragraph.push(lines[index])
      index += 1
    }
    blocks.push({ type: 'paragraph', inlines: parseInline(paragraph.join(' ')) })
  }
  return blocks
}

export function parseMarkdown(source: string): Block[] {
  const truncated = source.length > MAX_SOURCE_CHARS
  const text = truncated ? source.slice(0, MAX_SOURCE_CHARS) : source
  const blocks = parseBlocks(text.replace(/\r\n?/g, '\n').split('\n'), 0)
  if (truncated) blocks.push({ type: 'paragraph', inlines: [{ type: 'text', value: '…' }] })
  return blocks
}
