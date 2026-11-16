import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import {
  detectCandidates,
  extractAllRows,
  exportScrapeCsv,
  filterRows,
  validateCssSelector,
} from '@/core/scraper'
import { classifyTabUrl } from '@/chrome/contentScriptClient'
import { waitForLazyImages } from '@/chrome/content/scraper/waitForData'
import { scrollForMore } from '@/chrome/content/scraper/paginate'

const dir = path.dirname(fileURLToPath(import.meta.url))

describe('real public-page snapshots', () => {
  it('detects Wikipedia chemical-element table rows from live HTML', () => {
    document.body.innerHTML = readFileSync(path.join(dir, 'fixtures/wiki-elements.html'), 'utf8')
    const candidates = detectCandidates(document)
    expect(candidates.length).toBeGreaterThan(0)
    expect(candidates.some((c) => c.kind === 'table')).toBe(true)
    const table = candidates.find((c) => c.kind === 'table') ?? candidates[0]
    expect(table.sampleColumns.some((c) => c.attr === 'href')).toBe(true)
    expect(table.sampleColumns.some((c) => /element|name/i.test(c.label))).toBe(true)
    const rows = extractAllRows(table.rowSelector, [
      { key: 'z', label: 'Z', relativeSelector: 'td:nth-child(1)', attr: 'text' },
      { key: 'symbol', label: 'Symbol', relativeSelector: 'td:nth-child(2)', attr: 'text' },
      { key: 'name', label: 'Element', relativeSelector: 'td:nth-child(3)', attr: 'text' },
      { key: 'url', label: 'URL', relativeSelector: 'td:nth-child(3) a', attr: 'href' },
    ])
    const hydrogen = rows.find((r) => r.name.includes('Hydrogen'))
    expect(hydrogen?.symbol).toBe('H')
    expect(hydrogen?.url).toContain('Hydrogen')
    expect(rows.some((r) => r.name.includes('Helium'))).toBe(true)
  })

  it('extracts Hacker News story cards from live HTML', () => {
    document.body.innerHTML = readFileSync(path.join(dir, 'fixtures/hn-frontpage.html'), 'utf8')
    const rows = extractAllRows('tr.athing', [
      { key: 'title', label: 'Title', relativeSelector: '.titleline > a', attr: 'text' },
      { key: 'url', label: 'URL', relativeSelector: '.titleline > a', attr: 'href' },
    ])
    expect(rows.length).toBeGreaterThanOrEqual(10)
    expect(rows[0]?.title.length).toBeGreaterThan(3)
    expect(rows[0]?.url).toMatch(/^https?:\/\//)
    expect(rows.every((r) => r.title && r.url)).toBe(true)
    const csv = exportScrapeCsv(rows, [
      { key: 'title', label: 'Title', relativeSelector: '.titleline > a', attr: 'text' },
      { key: 'url', label: 'URL', relativeSelector: '.titleline > a', attr: 'href' },
    ])
    expect(csv).toContain('Title')
    expect(csv).toContain(rows[0]!.title.slice(0, 12))
  })
})

describe('scraper failure and scale cases', () => {
  it('classifies restricted browser pages as blocked', () => {
    expect(classifyTabUrl('chrome://settings')).toBe('RESTRICTED_PAGE')
    expect(classifyTabUrl('chrome-extension://abc/panel.html')).toBe('RESTRICTED_PAGE')
    expect(classifyTabUrl('https://chrome.google.com/webstore/detail/x')).toBe('RESTRICTED_PAGE')
    expect(classifyTabUrl('https://example.com/list')).toBeNull()
  })

  it('reports zero matches for valid selectors and errors for invalid ones', () => {
    document.body.innerHTML = `<div class="row">A</div>`
    const none = validateCssSelector('.missing')
    expect(none.ok).toBe(true)
    expect(none.count).toBe(0)
    const invalid = validateCssSelector('??')
    expect(invalid.ok).toBe(false)
    expect(invalid.error).toBeTruthy()
  })

  it('extracts, filters, and exports a large in-page dataset without inventing rows', () => {
    document.body.innerHTML = Array.from({ length: 320 }, (_, i) =>
      `<article class="card"><h2>Item ${i}</h2><a href="/p/${i}">link</a></article>`,
    ).join('')
    const rows = extractAllRows('.card', [
      { key: 'title', label: 'Title', relativeSelector: 'h2', attr: 'text' },
      { key: 'url', label: 'URL', relativeSelector: 'a', attr: 'href' },
    ])
    expect(rows).toHaveLength(320)
    const filtered = filterRows(rows, {
      search: 'Item 31',
      columnFilters: [{ columnKey: 'title', op: 'starts', value: 'Item 31' }],
    })
    expect(filtered.rows.length).toBeGreaterThan(0)
    expect(filtered.rows.every((r) => r.title.startsWith('Item 31'))).toBe(true)
    expect(exportScrapeCsv(filtered.rows, [
      { key: 'title', label: 'Title', relativeSelector: 'h2', attr: 'text' },
      { key: 'url', label: 'URL', relativeSelector: 'a', attr: 'href' },
    ])).toContain('Item 31')
  })

  it('promotes lazy image src before extract', async () => {
    document.body.innerHTML = `<div class="row"><img data-src="https://cdn.example/a.png" /></div>`
    await waitForLazyImages('.row', 50)
    const img = document.querySelector('img') as HTMLImageElement
    expect(img.getAttribute('src')).toContain('cdn.example/a.png')
  })

  it('scrolls for more and reports when the DOM did not grow', async () => {
    document.body.innerHTML = `<div class="row">A</div><div class="row">B</div>`
    const result = await scrollForMore('.row', 40)
    expect(result.ok).toBe(true)
    expect(result.grew).toBe(false)
  })
})
