import { describe, expect, it } from 'vitest'

import { buildCollectionQuery, sortState, toggleSort } from './collectionQuery'

describe('buildCollectionQuery', () => {
  it('encodes cursor pagination, sort, search, and filters', () => {
    const query = buildCollectionQuery({
      limit: 25,
      cursor: 'abc',
      sort: '-created_at',
      q: 'ada',
      filters: {
        'filter[status][eq]': 'active',
        'filter[role][eq]': undefined,
      },
    })
    const params = new URLSearchParams(query)
    expect(params.get('limit')).toBe('25')
    expect(params.get('cursor')).toBe('abc')
    expect(params.get('sort')).toBe('-created_at')
    expect(params.get('q')).toBe('ada')
    expect(params.get('filter[status][eq]')).toBe('active')
    expect(params.has('filter[role][eq]')).toBe(false)
  })
})

describe('toggleSort', () => {
  it('cycles descending then ascending', () => {
    expect(toggleSort('-created_at', 'email')).toBe('-email')
    expect(toggleSort('-email', 'email')).toBe('email')
    expect(toggleSort('email', 'email')).toBe('-email')
  })

  it('exposes aria-sort state', () => {
    expect(sortState('-created_at', 'created_at')).toBe('descending')
    expect(sortState('created_at', 'created_at')).toBe('ascending')
    expect(sortState('-created_at', 'email')).toBe('none')
  })
})
