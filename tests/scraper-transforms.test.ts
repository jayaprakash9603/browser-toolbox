import { describe, expect, it } from 'vitest'

import { analyzeQuality, applyTransforms, filterRows, uniqueRows } from '@/core/scraper'

describe('scraper transforms', () => {
  it('trims, normalizes, extracts url, and numbers', () => {
    expect(applyTransforms('  hi  ', [{ id: 'trim' }])).toBe('hi')
    expect(applyTransforms('a\n\nb', [{ id: 'normalizeWhitespace' }])).toBe('a b')
    expect(applyTransforms('go https://ex.com/x now', [{ id: 'extractUrl' }])).toBe('https://ex.com/x')
    expect(applyTransforms('Contact ada@ex.com please', [{ id: 'extractEmail' }])).toBe('ada@ex.com')
    expect(applyTransforms('$12.50', [{ id: 'toNumber' }])).toBe('12.5')
    expect(applyTransforms('Hello', [{ id: 'lower' }])).toBe('hello')
    expect(applyTransforms('x', [{ id: 'prefix', value: 'p-' }, { id: 'suffix', value: '-s' }])).toBe('p-x-s')
    expect(applyTransforms('aa-bb', [{ id: 'replace', find: '-', replace: ':' }])).toBe('aa:bb')
  })
})

describe('scraper quality and filter', () => {
  const columns = [
    { key: 'name', label: 'Name', relativeSelector: '.n', attr: 'text' as const },
    { key: 'url', label: 'URL', relativeSelector: 'a', attr: 'href' as const },
  ]

  it('scores missing values and duplicates', () => {
    const rows = [
      { name: 'A', url: 'https://a.com' },
      { name: 'A', url: 'https://a.com' },
      { name: '', url: 'not-a-url' },
    ]
    const report = analyzeQuality(rows, columns)
    expect(report.duplicateRows).toBe(1)
    expect(report.emptyCells).toBeGreaterThan(0)
    expect(report.suggestions.some((s) => s.id === 'removeDuplicates')).toBe(true)
    expect(uniqueRows(rows, columns)).toHaveLength(2)
  })

  it('suggests date normalization', () => {
    const report = analyzeQuality(
      [{ name: 'A', when: '2024-01-02' }, { name: 'B', when: 'March 3, 2024' }],
      [
        { key: 'name', label: 'Name', relativeSelector: '.n', attr: 'text' },
        { key: 'when', label: 'When', relativeSelector: '.d', attr: 'text', dataType: 'date' },
      ],
    )
    expect(report.suggestions.some((s) => s.id === 'normalizeDates')).toBe(true)
  })

  it('filters, sorts, and searches without mutating source', () => {
    const source = [
      { name: 'Beta', url: 'https://b.com' },
      { name: 'Alpha', url: 'https://a.com' },
      { name: '', url: 'https://c.com' },
    ]
    const copy = source.map((r) => ({ ...r }))
    const filtered = filterRows(source, { search: 'alp', columnFilters: [], sortKey: 'name', sortDir: 'asc' })
    expect(filtered.rows.map((r) => r.name)).toEqual(['Alpha'])
    const empty = filterRows(source, {
      search: '',
      columnFilters: [{ columnKey: 'name', op: 'empty' }],
    })
    expect(empty.rows).toHaveLength(1)
    const numeric = filterRows(
      [
        { n: '10' },
        { n: '2' },
        { n: '3' },
      ],
      { search: '', columnFilters: [{ columnKey: 'n', op: 'gt', value: '3' }], sortKey: 'n', sortDir: 'desc' },
    )
    expect(numeric.rows.map((r) => r.n)).toEqual(['10'])
    const starts = filterRows(source, {
      search: '',
      columnFilters: [{ columnKey: 'name', op: 'starts', value: 'Al' }],
    })
    expect(starts.rows.map((r) => r.name)).toEqual(['Alpha'])
    const gte = filterRows(
      [{ n: '10' }, { n: '2' }, { n: '3' }],
      { search: '', columnFilters: [{ columnKey: 'n', op: 'gte', value: '3' }], sortKey: 'n', sortDir: 'asc' },
    )
    expect(gte.rows.map((r) => r.n)).toEqual(['3', '10'])
    expect(source).toEqual(copy)
  })
})
