import { describe, expect, it } from 'vitest'

import { SCRAPER_PICK_KEY, buildPickResult } from '@/core/scraper'
import { cancelScraperPick, isScraperPickActive, startScraperPick } from '@/chrome/content/scraper/picker'

describe('visual pick result builder', () => {
  it('generalizes a clicked card into a repeated row selector', () => {
    document.body.innerHTML = `
      <div class="grid">
        <article class="card"><h2>Watch</h2><a href="/dp/A">link</a></article>
        <article class="card"><h2>Phone</h2><a href="/dp/B">link</a></article>
        <article class="card"><h2>Case</h2><a href="/dp/C">link</a></article>
      </div>
    `
    const card = document.querySelector('article')!
    const result = buildPickResult('row', card)
    expect(result.mode).toBe('row')
    expect(result.matchCount).toBeGreaterThanOrEqual(3)
    expect(document.querySelectorAll(result.rowSelector!).length).toBeGreaterThanOrEqual(3)
  })

  it('builds a column selector relative to the row and infers href', () => {
    document.body.innerHTML = `
      <div class="row"><a class="title" href="https://shop.example/p/1">Alpha</a></div>
      <div class="row"><a class="title" href="https://shop.example/p/2">Beta</a></div>
    `
    const link = document.querySelector('a')!
    const result = buildPickResult('column', link, 'div.row')
    expect(result.mode).toBe('column')
    expect(result.attr).toBe('href')
    expect(result.selector).toContain('a')
    expect(result.sample).toContain('shop.example')
    expect(result.matchCount).toBe(2)
  })

  it('asks for confirm after a page click and persists only on Confirm', async () => {
    document.body.innerHTML = `
      <ul class="list">
        <li class="item">One</li>
        <li class="item">Two</li>
        <li class="item">Three</li>
      </ul>
    `
    startScraperPick('row')
    expect(isScraperPickActive()).toBe(true)
    const item = document.querySelector('li')!
    item.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
    item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    const bar = document.getElementById('toolbox-scraper-picker-confirm')
    expect(bar).toBeTruthy()
    expect(bar?.textContent).toMatch(/selected/i)
    const confirm = [...bar!.querySelectorAll('button')].find((b) => b.textContent === 'Confirm')
    confirm?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await Promise.resolve()
    const stored = await chrome.storage.session.get(SCRAPER_PICK_KEY)
    expect((stored[SCRAPER_PICK_KEY] as { mode?: string } | undefined)?.mode).toBe('row')
    cancelScraperPick()
  })

  it('cancels pick on Escape without writing a result', async () => {
    await chrome.storage.session.remove(SCRAPER_PICK_KEY)
    document.body.innerHTML = `<div class="x">A</div><div class="x">B</div>`
    startScraperPick('row')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(isScraperPickActive()).toBe(false)
    const stored = await chrome.storage.session.get(SCRAPER_PICK_KEY)
    expect(stored[SCRAPER_PICK_KEY]).toBeUndefined()
  })
})
