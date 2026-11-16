import { describe, expect, it } from 'vitest'

import { detectCandidates, extractAllRows, extractRawValue, validateCssSelector } from '@/core/scraper'

describe('scraper detect', () => {
  it('finds table rows with kind, name, and confidence', () => {
    document.body.innerHTML = `
      <nav><a>Home</a></nav>
      <table>
        <caption>Prices</caption>
        <thead><tr><th>Name</th><th>Cost</th></tr></thead>
        <tbody>
        <tr><td>A</td><td>1</td></tr>
        <tr><td>B</td><td>2</td></tr>
        <tr><td>C</td><td>3</td></tr>
      </tbody></table>
      <footer>foot</footer>
    `
    const list = detectCandidates(document)
    expect(list.length).toBeGreaterThan(0)
    expect(list[0].rowCount).toBeGreaterThanOrEqual(2)
    expect(list[0].kind).toBe('table')
    expect(list[0].name).toMatch(/Prices|Name/)
    expect(list[0].columnCount).toBeGreaterThan(0)
    expect(list[0].sampleColumns.some((c) => /name/i.test(c.label))).toBe(true)
    expect(list[0].sampleColumns.some((c) => c.relativeSelector.includes('td:nth-child'))).toBe(true)
    expect(list[0].confidence).toBeGreaterThan(0)
    expect(list[0].confidence).toBeLessThanOrEqual(99)
  })

  it('finds repeating list items', () => {
    document.body.innerHTML = `
      <ul class="results">
        <li class="item"><a href="/1">One</a></li>
        <li class="item"><a href="/2">Two</a></li>
        <li class="item"><a href="/3">Three</a></li>
      </ul>
    `
    const list = detectCandidates(document)
    expect(list.length).toBeGreaterThan(0)
    expect(list[0].rowCount).toBeGreaterThanOrEqual(2)
    expect(list[0].kind).toBe('list')
  })

  it('finds repeated cards and ranks multiple candidates', () => {
    document.body.innerHTML = `
      <div class="grid">
        <article class="card"><h2>A</h2><a href="/a">link</a><img src="https://example.com/a.png" alt="A" /></article>
        <article class="card"><h2>B</h2><a href="/b">link</a><img src="https://example.com/b.png" alt="B" /></article>
        <article class="card"><h2>C</h2><a href="/c">link</a><img src="https://example.com/c.png" alt="C" /></article>
      </div>
      <ul class="side">
        <li>x</li><li>y</li>
      </ul>
    `
    const list = detectCandidates(document)
    expect(list.length).toBeGreaterThan(1)
    expect(list.some((c) => c.kind === 'cards' || c.kind === 'list')).toBe(true)
  })

  it('returns nothing useful on an empty page', () => {
    document.body.innerHTML = `<p>Hello</p>`
    const list = detectCandidates(document)
    expect(list.every((c) => c.rowCount >= 2)).toBe(true)
  })
})

describe('scraper selectors', () => {
  it('validates css selectors', () => {
    document.body.innerHTML = `<div class="row"></div><div class="row"></div>`
    expect(validateCssSelector('.row').count).toBe(2)
    expect(validateCssSelector('').ok).toBe(false)
    expect(validateCssSelector('?? invalid').ok).toBe(false)
  })

  it('extracts href, src, alt, and attributes', () => {
    document.body.innerHTML = `
      <div class="row"><a href="/p">n</a><img src="https://example.com/i.png" alt="pic" data-id="42" /></div>
    `
    const row = document.querySelector('.row')!
    expect(extractRawValue(row, { key: 'u', label: 'u', relativeSelector: 'a', attr: 'href' })).toContain('/p')
    expect(extractRawValue(row, { key: 'i', label: 'i', relativeSelector: 'img', attr: 'src' })).toContain('i.png')
    expect(extractRawValue(row, { key: 'a', label: 'a', relativeSelector: 'img', attr: 'alt' })).toBe('pic')
    expect(
      extractRawValue(row, {
        key: 'd',
        label: 'd',
        relativeSelector: 'img',
        attr: 'attr',
        attributeName: 'data-id',
      }),
    ).toBe('42')
  })

  it('extracts all rows from a selector', () => {
    document.body.innerHTML = `
      <div class="row"><span class="t">One</span></div>
      <div class="row"><span class="t">Two</span></div>
    `
    const rows = extractAllRows('.row', [{ key: 't', label: 'Title', relativeSelector: '.t', attr: 'text' }])
    expect(rows).toEqual([{ t: 'One' }, { t: 'Two' }])
  })

  it('extracts a public email from mixed text when the column type is email', () => {
    document.body.innerHTML = `<div class="row"><span class="c">Write to ada@shop.example for stock</span></div>`
    const rows = extractAllRows('.row', [
      { key: 'email', label: 'Email', relativeSelector: '.c', attr: 'text', dataType: 'email' },
    ])
    expect(rows[0]?.email).toBe('ada@shop.example')
  })

  it('still extracts hidden columns so they can be shown or exported later', () => {
    document.body.innerHTML = `
      <div class="row"><span class="t">One</span><span class="s">secret</span></div>
    `
    const rows = extractAllRows('.row', [
      { key: 't', label: 'Title', relativeSelector: '.t', attr: 'text' },
      { key: 's', label: 'Secret', relativeSelector: '.s', attr: 'text', hidden: true },
    ])
    expect(rows).toEqual([{ t: 'One', s: 'secret' }])
  })
})
