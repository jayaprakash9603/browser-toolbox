import { describe, expect, it } from 'vitest'

import { isSafeLinkUrl } from '@/core/mindmap/safety'
import { MAX_SOURCE_CHARS, parseInline, parseMarkdown } from '@/core/mindmap/markdown'
import { summarizeTasks } from '@/core/mindmap/tasks'
import type { MindMapTopic } from '@/core/mindmap/types'

/** Hostile inputs. Each must render as inert text or be dropped, never as an active element. */
const XSS_FIXTURES = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '[click](javascript:alert(1))',
  '[click](JaVaScRiPt:alert(1))',
  '[data](data:text/html;base64,PHNjcmlwdD4=)',
  '[vbs](vbscript:msgbox(1))',
  '[file](file:///etc/passwd)',
  '[space](java\tscript:alert(1))',
  '<iframe src="https://evil.test"></iframe>',
  '![x](javascript:alert(1))',
]

function collectLinks(source: string): string[] {
  return parseMarkdown(source).flatMap((block) => {
    const inlines = 'inlines' in block ? block.inlines : []
    return inlines
      .filter((run) => run.type === 'link')
      .map((run) => (run.type === 'link' ? run.href : ''))
  })
}

describe('isSafeLinkUrl', () => {
  it('allows http, https, and mailto', () => {
    expect(isSafeLinkUrl('https://example.com/a?b=1')).toBe(true)
    expect(isSafeLinkUrl('http://example.com')).toBe(true)
    expect(isSafeLinkUrl('mailto:team@example.com')).toBe(true)
  })

  it('rejects other schemes, relative URLs, whitespace, and control characters', () => {
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,x',
      'file:///etc/passwd',
      '/relative',
      'https://a b.test',
      'https://a.test/\u0007',
    ]) {
      expect(isSafeLinkUrl(url), url).toBe(false)
    }
    expect(isSafeLinkUrl('')).toBe(false)
    expect(isSafeLinkUrl(`https://a.test/${'x'.repeat(2100)}`)).toBe(false)
  })
})

describe('markdown XSS fixtures', () => {
  it.each(XSS_FIXTURES)('produces no active link for %s', (source) => {
    for (const href of collectLinks(source)) {
      expect(isSafeLinkUrl(href)).toBe(true)
    }
  })

  it('keeps raw HTML as literal text', () => {
    const [block] = parseMarkdown('<script>alert(1)</script>')
    expect(block).toEqual({
      type: 'paragraph',
      inlines: [{ type: 'text', value: '<script>alert(1)</script>' }],
    })
  })

  it('degrades unsafe links to their label', () => {
    const runs = parseInline('[click](javascript:alert(1))')
    expect(runs).toEqual([{ type: 'text', value: 'click' }])
  })

  it('keeps a safe link', () => {
    expect(parseInline('see [docs](https://example.com)')).toEqual([
      { type: 'text', value: 'see ' },
      { type: 'link', href: 'https://example.com', label: 'docs' },
    ])
  })
})

describe('markdown parsing', () => {
  it('parses headings, lists, quotes, and fenced code', () => {
    const blocks = parseMarkdown(
      ['# Title', '', '- one', '- **two**', '', '> quoted', '', '```', '<b>raw</b>', '```'].join(
        '\n',
      ),
    )
    expect(blocks.map((block) => block.type)).toEqual(['heading', 'list', 'quote', 'code'])
    expect(blocks[3]).toEqual({ type: 'code', value: '<b>raw</b>' })
  })

  it('leaves unmatched markers as text', () => {
    expect(parseInline('a * b and _c')).toEqual([{ type: 'text', value: 'a * b and _c' }])
  })

  it('cuts oversized input and marks the cut', () => {
    const blocks = parseMarkdown('a'.repeat(MAX_SOURCE_CHARS + 10))
    const last = blocks[blocks.length - 1]
    expect(last).toEqual({ type: 'paragraph', inlines: [{ type: 'text', value: '…' }] })
  })
})

function topic(
  id: string,
  task?: MindMapTopic['task'],
  children: MindMapTopic[] = [],
): MindMapTopic {
  return { id, text: id, children, ...(task ? { task } : {}) }
}

describe('summarizeTasks', () => {
  it('rolls up tasks across the subtree', () => {
    const root = topic('root', { status: 'done' }, [
      topic('a', { status: 'doing' }, [topic('a1', { status: 'done' })]),
      topic('b', { status: 'blocked' }),
      topic('c'),
    ])
    expect(summarizeTasks(root)).toEqual({
      total: 4,
      todo: 0,
      doing: 1,
      done: 2,
      blocked: 1,
      progress: 0.5,
    })
  })

  it('reports zero progress for a subtree without tasks', () => {
    expect(summarizeTasks(topic('empty'))).toEqual({
      total: 0,
      todo: 0,
      doing: 0,
      done: 0,
      blocked: 0,
      progress: 0,
    })
  })
})
