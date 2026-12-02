import { describe, expect, it } from 'vitest'

import { confidenceBand, createTextAnchor, needsReattach, resolveTextQuote } from '@/core/webNotes/anchors'

const SOURCE = 'React is a JavaScript library for building user interfaces. Vue is another library.'

describe('text quote anchoring', () => {
  it('restores an exact quote with surrounding context', () => {
    const start = SOURCE.indexOf('React is a JavaScript library')
    const end = start + 'React is a JavaScript library for building user interfaces.'.length
    const anchor = createTextAnchor(SOURCE, start, end)
    const match = resolveTextQuote(SOURCE, anchor)
    expect(match?.start).toBe(start)
    expect(match?.end).toBe(end)
    expect(match?.confidence).toBeGreaterThanOrEqual(0.9)
    expect(confidenceBand(match!.confidence)).toBe('high')
  })

  it('picks the occurrence that matches prefix and suffix when text repeats', () => {
    const repeated = 'alpha hello world beta hello world gamma'
    const second = repeated.lastIndexOf('hello world')
    const anchor = createTextAnchor(repeated, second, second + 'hello world'.length)
    const match = resolveTextQuote(repeated, anchor)
    expect(match?.start).toBe(second)
    expect(match?.ambiguous).toBe(true)
  })

  it('falls back to normalized matching', () => {
    const source = 'Hello   WORLD from docs'
    const match = resolveTextQuote(source, { exactText: 'hello world' })
    expect(match).toBeTruthy()
    expect(match!.confidence).toBeLessThan(0.9)
  })

  it('marks missing quotes as needing reattachment', () => {
    const match = resolveTextQuote(SOURCE, { exactText: 'this sentence is gone' })
    expect(match).toBeNull()
    expect(needsReattach(undefined, false)).toBe(true)
    expect(needsReattach(0.5, true)).toBe(true)
    expect(needsReattach(0.92, true)).toBe(false)
  })

  it('keeps overlapping quotes independent', () => {
    const source = 'library for building library for building apps'
    const quote = 'library for building'
    const first = source.indexOf(quote)
    const second = source.lastIndexOf(quote)
    expect(resolveTextQuote(source, createTextAnchor(source, first, first + quote.length))?.start).toBe(first)
    expect(resolveTextQuote(source, createTextAnchor(source, second, second + quote.length))?.start).toBe(second)
  })

  it('resolves many quotes against one source without dropping matches', () => {
    const source = Array.from({ length: 40 }, (_, index) => `token${index} unique phrase ${index}`).join(' ')
    const hits = Array.from({ length: 40 }, (_, index) => {
      const needle = `unique phrase ${index}`
      return resolveTextQuote(source, { exactText: needle })
    })
    expect(hits.every((hit) => hit && hit.confidence >= 0.7)).toBe(true)
  })
})
