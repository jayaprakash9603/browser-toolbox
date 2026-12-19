import { describe, expect, it } from 'vitest'

import {
  DEFAULT_ATTRIBUTE_PRIORITY,
  isValidAttributeName,
  normalizeAttributeName,
  sanitizeAttributePriority,
} from '@/core/engines/selector-studio'

describe('attribute priority names', () => {
  it('normalizes case and surrounding space', () => {
    expect(normalizeAttributeName('  Data-QA ')).toBe('data-qa')
  })

  it('accepts HTML attribute names and rejects anything that could break an XPath predicate', () => {
    for (const name of ['data-testid', 'aria-label', 'xlink:href', 'ng.model', '_private']) {
      expect(isValidAttributeName(name)).toBe(true)
    }
    for (const name of ['', '1abc', 'x y', 'a"b', "a'b", 'a]b', 'a[b', '@id', 'a/b']) {
      expect(isValidAttributeName(name)).toBe(false)
    }
  })

  it('keeps the saved order, lowercases, and drops invalid and repeated names', () => {
    expect(sanitizeAttributePriority(['ID', 'data-qa', 'id', ' name ', 'bad name', 42])).toEqual([
      'id',
      'data-qa',
      'name',
    ])
  })

  it('falls back to the default priority when nothing usable is left', () => {
    expect(sanitizeAttributePriority(undefined)).toEqual([...DEFAULT_ATTRIBUTE_PRIORITY])
    expect(sanitizeAttributePriority('data-testid')).toEqual([...DEFAULT_ATTRIBUTE_PRIORITY])
    expect(sanitizeAttributePriority(['', '  ', '1x'])).toEqual([...DEFAULT_ATTRIBUTE_PRIORITY])
  })

  it('returns a fresh array, so a caller cannot change the default', () => {
    const first = sanitizeAttributePriority(undefined)
    first.push('extra')
    expect(sanitizeAttributePriority(undefined)).toEqual([...DEFAULT_ATTRIBUTE_PRIORITY])
  })
})
