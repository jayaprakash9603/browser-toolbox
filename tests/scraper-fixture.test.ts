import { describe, expect, it } from 'vitest'

import {
  analyzeQuality,
  applyUrlPattern,
  detectCandidates,
  exportScrapeCsv,
  exportScrapeJson,
  exportScrapeTsv,
  extractAllRows,
  extractAllRowsDetailed,
  filterRows,
  uniqueRows,
  type ScrapeColumn,
} from '@/core/scraper'
import { clickLoadMore, clickNextButton } from '@/chrome/content/scraper/paginate'

const CATALOG = `
<main>
  <h1>Smartwatches</h1>
  <section class="results">
    <article class="s-result-item" data-asin="B0WATCH1">
      <img data-src="https://cdn.example/w1.jpg" alt="Series 9" />
      <h2 class="title"><a href="/dp/B0WATCH1">Apple Watch Series 9</a></h2>
      <span class="price">$329.00</span>
      <span class="rating">4.8</span>
    </article>
    <article class="s-result-item" data-asin="B0WATCH2">
      <img data-src="https://cdn.example/w2.jpg" alt="Pixel Watch" />
      <h2 class="title"><a href="/dp/B0WATCH2">Google Pixel Watch 2</a></h2>
      <span class="price">$349.00</span>
      <span class="rating">4.5</span>
    </article>
    <article class="s-result-item" data-asin="B0WATCH3">
      <img data-src="https://cdn.example/w3.jpg" alt="Galaxy Watch" />
      <h2 class="title"><a href="/dp/B0WATCH3">Samsung Galaxy Watch 6</a></h2>
      <span class="price">$249.00</span>
      <span class="rating">4.6</span>
    </article>
    <article class="s-result-item" data-asin="B0WATCH1">
      <img data-src="https://cdn.example/w1.jpg" alt="Series 9" />
      <h2 class="title"><a href="/dp/B0WATCH1">Apple Watch Series 9</a></h2>
      <span class="price">$329.00</span>
      <span class="rating">4.8</span>
    </article>
  </section>
  <nav>
    <a rel="next" href="?page=2">Next</a>
    <button type="button" id="more">Load more</button>
  </nav>
</main>
`

const COLUMNS: ScrapeColumn[] = [
  { key: 'title', label: 'Title', relativeSelector: 'h2 a', attr: 'text' },
  { key: 'url', label: 'Product URL', relativeSelector: 'h2 a', attr: 'href' },
  { key: 'price', label: 'Price', relativeSelector: '.price', attr: 'text', transforms: [{ id: 'toNumber' }] },
  { key: 'image', label: 'Image', relativeSelector: 'img', attr: 'src' },
  { key: 'asin', label: 'ASIN', relativeSelector: '', attr: 'attr', attributeName: 'data-asin' },
]

describe('real catalog page fixture', () => {
  it('detects the product cards, extracts live DOM values, and exports them', () => {
    document.body.innerHTML = CATALOG
    const candidates = detectCandidates(document)
    expect(candidates.length).toBeGreaterThan(0)
    const cards = candidates.find((c) => c.kind === 'cards' || c.rowSelector.includes('s-result-item')) ?? candidates[0]
    expect(cards.rowCount).toBeGreaterThanOrEqual(4)
    expect(cards.columnCount).toBeGreaterThan(0)

    document.querySelectorAll('img[data-src]').forEach((img) => {
      if (img instanceof HTMLImageElement) img.src = img.getAttribute('data-src') ?? ''
    })

    const { rows, rawRows } = extractAllRowsDetailed(cards.rowSelector, COLUMNS)
    expect(rows.length).toBeGreaterThanOrEqual(4)
    expect(rows[0]?.title).toContain('Apple Watch')
    expect(rows[0]?.url).toContain('/dp/B0WATCH1')
    expect(rows[0]?.price).toBe('329')
    expect(rawRows[0]?.price).toContain('329')
    expect(rows.some((r) => !r.title)).toBe(false)

    const quality = analyzeQuality(rows, COLUMNS)
    expect(quality.duplicateRows).toBeGreaterThan(0)
    const unique = uniqueRows(rows, COLUMNS)
    expect(unique.length).toBeLessThan(rows.length)

    const cheap = filterRows(unique, {
      search: '',
      columnFilters: [{ columnKey: 'price', op: 'lt', value: '300' }],
      sortKey: 'price',
      sortDir: 'asc',
    })
    expect(cheap.rows.every((r) => Number(r.price) < 300)).toBe(true)

    const csv = exportScrapeCsv(unique, COLUMNS)
    expect(csv).toContain('Title')
    expect(csv).toContain('Apple Watch')
    const json = JSON.parse(exportScrapeJson(unique, COLUMNS)) as Array<Record<string, string>>
    expect(json[0]?.Title).toBeTruthy()
    expect(exportScrapeTsv(unique, COLUMNS)).toContain('\t')
  })

  it('clicks next and load-more against the live DOM', async () => {
    document.body.innerHTML = CATALOG
    const more = document.getElementById('more')!
    more.addEventListener('click', () => {
      const section = document.querySelector('.results')!
      section.insertAdjacentHTML(
        'beforeend',
        `<article class="s-result-item" data-asin="B0NEW"><h2 class="title"><a href="/dp/B0NEW">New Watch</a></h2><span class="price">$99</span></article>`,
      )
    })
    const grown = await clickLoadMore('#more', '.s-result-item', 50)
    expect(grown.ok).toBe(true)
    expect(grown.grew).toBe(true)
    expect(document.querySelectorAll('.s-result-item').length).toBe(5)

    const next = document.querySelector('a[rel="next"]') as HTMLAnchorElement
    next.addEventListener('click', (event) => {
      event.preventDefault()
      document.querySelector('.title')!.textContent = 'Page two title'
    })
    const clicked = await clickNextButton('a[rel="next"]', '.s-result-item', 50)
    expect(clicked.ok).toBe(true)
  })

  it('extracts missing cells as empty strings rather than inventing values', () => {
    document.body.innerHTML = `
      <div class="row"><span class="name">A</span></div>
      <div class="row"><span class="name">B</span><span class="price">$1</span></div>
    `
    const rows = extractAllRows('.row', [
      { key: 'name', label: 'Name', relativeSelector: '.name', attr: 'text' },
      { key: 'price', label: 'Price', relativeSelector: '.price', attr: 'text' },
    ])
    expect(rows[0]?.price).toBe('')
    expect(rows[1]?.price).toContain('1')
  })
})

describe('url pattern pagination', () => {
  it('fills {page} without inventing extra query values', () => {
    expect(applyUrlPattern('https://shop.example/s?k=watch&page={page}', 4)).toBe(
      'https://shop.example/s?k=watch&page=4',
    )
  })
})
