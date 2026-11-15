import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import type { ExtensionMessage } from '@/core/messaging/types'
import { DEFAULT_SCRAPE_CONFIG } from '@/core/scraper'
import { handleScraperMessage, isScraperPageMessage } from '@/chrome/content/scraper/handlers'

const dir = path.dirname(fileURLToPath(import.meta.url))

function dispatch(message: ExtensionMessage) {
  return new Promise<unknown>((resolve, reject) => {
    let settled = false
    const sendResponse = (res: { ok: true; data: unknown } | { ok: false; error: string }) => {
      settled = true
      if (res.ok) resolve(res.data)
      else reject(new Error(res.error))
    }
    const keep = handleScraperMessage(message, sendResponse)
    if (keep !== true && !settled) reject(new Error(`${message.type} produced no response`))
  })
}

describe('content-script scraper routing', () => {
  it('forwards page scraper messages and keeps job messages in the service worker', () => {
    for (const type of [
      'SCRAPER_DETECT',
      'SCRAPER_EXTRACT',
      'SCRAPER_TEST_SELECTOR',
      'SCRAPER_LOAD_MORE',
      'SCRAPER_NUMBERED',
      'SCRAPER_NEXT',
      'SCRAPER_SCROLL',
    ]) {
      expect(isScraperPageMessage(type)).toBe(true)
    }
    expect(isScraperPageMessage('SCRAPER_JOB_START')).toBe(false)
    expect(isScraperPageMessage('SCRAPER_JOB_PAUSE')).toBe(false)
  })
})

describe('content-script scraper handlers on real pages', () => {
  it('detects and extracts Wikipedia element rows through the page message path', async () => {
    document.body.innerHTML = readFileSync(path.join(dir, 'fixtures/wiki-elements.html'), 'utf8')
    const detected = (await dispatch({ type: 'SCRAPER_DETECT', candidateIndex: 0 })) as {
      candidate: { rowSelector: string; kind: string; rowCount: number }
      candidateCount: number
    }
    expect(detected.candidateCount).toBeGreaterThan(0)
    expect(detected.candidate.kind).toBe('table')
    expect(detected.candidate.rowCount).toBeGreaterThanOrEqual(2)

    const tested = (await dispatch({
      type: 'SCRAPER_TEST_SELECTOR',
      selector: detected.candidate.rowSelector,
    })) as { ok: boolean; count: number }
    expect(tested.ok).toBe(true)
    expect(tested.count).toBeGreaterThanOrEqual(2)

    const extracted = (await dispatch({
      type: 'SCRAPER_EXTRACT',
      config: {
        ...DEFAULT_SCRAPE_CONFIG,
        rowSelector: detected.candidate.rowSelector,
        columns: [
          { key: 'name', label: 'Element', relativeSelector: 'td:nth-child(3)', attr: 'text' },
          { key: 'url', label: 'URL', relativeSelector: 'td:nth-child(3) a', attr: 'href' },
        ],
      },
    })) as { rows: Array<{ name: string; url: string }> }
    expect(extracted.rows.some((row) => row.name.includes('Hydrogen'))).toBe(true)
    expect(extracted.rows.some((row) => row.url.includes('Hydrogen'))).toBe(true)
  })

  it('extracts HN stories and clicks load-more / numbered controls on the live DOM', async () => {
    document.body.innerHTML = `${readFileSync(path.join(dir, 'fixtures/hn-frontpage.html'), 'utf8')}
      <nav>
        <a rel="next" href="?p=2">Next</a>
        <a href="?p=2">2</a>
        <button type="button" id="more">Load more</button>
      </nav>`
    const more = document.getElementById('more')!
    more.addEventListener('click', () => {
      document.querySelector('table')?.insertAdjacentHTML(
        'beforeend',
        `<tr class="athing"><td class="title"><span class="titleline"><a href="https://example.com/new">Fresh story</a></span></td></tr>`,
      )
    })

    const extracted = (await dispatch({
      type: 'SCRAPER_EXTRACT',
      config: {
        ...DEFAULT_SCRAPE_CONFIG,
        rowSelector: 'tr.athing',
        columns: [
          { key: 'title', label: 'Title', relativeSelector: '.titleline > a', attr: 'text' },
          { key: 'url', label: 'URL', relativeSelector: '.titleline > a', attr: 'href' },
        ],
      },
    })) as { rows: Array<{ title: string; url: string }> }
    expect(extracted.rows.length).toBeGreaterThanOrEqual(10)
    expect(extracted.rows[0]?.url).toMatch(/^https?:\/\//)

    const grown = (await dispatch({
      type: 'SCRAPER_LOAD_MORE',
      selector: '#more',
      rowSelector: 'tr.athing',
      maxWaitMs: 80,
    })) as { ok: boolean; grew: boolean }
    expect(grown.ok).toBe(true)
    expect(grown.grew).toBe(true)

    const numbered = (await dispatch({
      type: 'SCRAPER_NUMBERED',
      page: 2,
      rowSelector: 'tr.athing',
      maxWaitMs: 80,
    })) as { ok: boolean }
    expect(numbered.ok).toBe(true)
  })
})
