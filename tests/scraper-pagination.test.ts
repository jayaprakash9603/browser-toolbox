import { describe, expect, it } from 'vitest'

import {
  applyUrlPattern,
  bestLoadMoreSelector,
  currentPageFromUrl,
  findNumberedPageLink,
  findPaginationCandidates,
} from '@/core/scraper'

describe('scraper pagination', () => {
  it('ranks rel=next highest', () => {
    document.body.innerHTML = `
      <a href="/p1">Prev</a>
      <a rel="next" href="/p2">Next</a>
      <a class="disabled" aria-disabled="true">Next</a>
    `
    const list = findPaginationCandidates(document)
    expect(list[0]?.element.getAttribute('rel')).toContain('next')
  })

  it('finds load more and numbered page links', () => {
    document.body.innerHTML = `
      <button>Load more</button>
      <a href="?page=2">2</a>
      <a href="?page=3">3</a>
    `
    expect(bestLoadMoreSelector(document)).toBeTruthy()
    expect(findNumberedPageLink(2, document)?.textContent?.trim()).toBe('2')
  })

  it('applies url page patterns', () => {
    expect(applyUrlPattern('https://ex.com/p?page={page}', 4)).toBe('https://ex.com/p?page=4')
    expect(currentPageFromUrl('https://ex.com/search?page=3')).toBe(3)
  })
})
