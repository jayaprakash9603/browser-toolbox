import { describe, expect, it, vi } from 'vitest'

import { runScrapeJobLoop, type ScrapeConfig } from '@/core/scraper'

const baseConfig: ScrapeConfig = {
  rowSelector: '.row',
  columns: [],
  mode: 'none',
  delayMinMs: 10,
  delayMaxMs: 20,
  maxWaitMs: 100,
  maxPages: 5,
}

describe('scraper job runner', () => {
  it('stops immediately for mode none', async () => {
    const onUpdate = vi.fn()
    await runScrapeJobLoop(baseConfig, [{ a: '1' }], {
      sleep: async () => {},
      randomDelay: () => 10,
      extractPage: async () => [],
      clickNext: async () => ({ ok: true }),
      scrollMore: async () => ({ ok: true, grew: true }),
      waitAfterNav: async () => {},
      shouldStop: () => false,
      onUpdate,
    })
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ phase: 'done' }))
  })

  it('pauses when shouldPause becomes true', async () => {
    const onUpdate = vi.fn()
    let paused = false
    await runScrapeJobLoop(
      { ...baseConfig, mode: 'click', nextSelector: 'a.next', maxPages: 5 },
      [{ a: '1' }],
      {
        sleep: async () => {
          paused = true
        },
        randomDelay: () => 10,
        extractPage: async () => [{ a: '2' }],
        clickNext: async () => ({ ok: true, navigated: true }),
        scrollMore: async () => ({ ok: true, grew: true }),
        waitAfterNav: async () => {},
        shouldStop: () => false,
        shouldPause: () => paused,
        onUpdate,
      },
    )
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ phase: 'paused' }))
  })

  it('stops click pagination at max pages and detects repeated pages', async () => {
    const onUpdate = vi.fn()
    await runScrapeJobLoop(
      { ...baseConfig, mode: 'click', nextSelector: 'a.next', maxPages: 2, delayMinMs: 0, delayMaxMs: 0 },
      [{ a: '1' }],
      {
        sleep: async () => {},
        randomDelay: () => 0,
        extractPage: async () => [{ a: '1' }],
        clickNext: async () => ({ ok: true, navigated: true }),
        scrollMore: async () => ({ ok: true, grew: true }),
        waitAfterNav: async () => {},
        shouldStop: () => false,
        onUpdate,
      },
    )
    const phases = onUpdate.mock.calls.map((c) => c[0].phase)
    expect(phases).toContain('done')
  })

  it('uses load-more growth and numbered navigation', async () => {
    const clickLoadMore = vi.fn(async () => ({ ok: false, grew: false }))
    const clickNumbered = vi.fn(async () => ({ ok: false }))
    await runScrapeJobLoop(
      { ...baseConfig, mode: 'loadMore', nextSelector: 'button.more', delayMinMs: 0, delayMaxMs: 0 },
      [{ a: '1' }],
      {
        sleep: async () => {},
        randomDelay: () => 0,
        extractPage: async () => [{ a: '2' }],
        clickNext: async () => ({ ok: true }),
        clickLoadMore,
        scrollMore: async () => ({ ok: true, grew: true }),
        waitAfterNav: async () => {},
        shouldStop: () => false,
        onUpdate: vi.fn(),
      },
    )
    expect(clickLoadMore).toHaveBeenCalled()

    await runScrapeJobLoop(
      { ...baseConfig, mode: 'numbered', delayMinMs: 0, delayMaxMs: 0 },
      [{ a: '1' }],
      {
        sleep: async () => {},
        randomDelay: () => 0,
        extractPage: async () => [{ a: '2' }],
        clickNext: async () => ({ ok: true }),
        clickNumbered,
        scrollMore: async () => ({ ok: true, grew: true }),
        waitAfterNav: async () => {},
        shouldStop: () => false,
        onUpdate: vi.fn(),
      },
    )
    expect(clickNumbered).toHaveBeenCalled()
  })

  it('stops infinite scroll when content stops growing and honours maxRows', async () => {
    const onUpdate = vi.fn()
    const scrollMore = vi.fn(async () => ({ ok: true, grew: false }))
    await runScrapeJobLoop(
      { ...baseConfig, mode: 'scroll', delayMinMs: 0, delayMaxMs: 0, maxPages: 10 },
      [{ a: '1' }],
      {
        sleep: async () => {},
        randomDelay: () => 0,
        extractPage: async () => [{ a: '2' }],
        clickNext: async () => ({ ok: true }),
        scrollMore,
        waitAfterNav: async () => {},
        shouldStop: () => false,
        onUpdate,
      },
    )
    expect(scrollMore).toHaveBeenCalled()
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ phase: 'done' }))

    const capped = vi.fn()
    await runScrapeJobLoop(
      { ...baseConfig, mode: 'click', nextSelector: 'a.next', delayMinMs: 0, delayMaxMs: 0, maxPages: 20, maxRows: 3 },
      [{ a: '1' }, { a: '2' }],
      {
        sleep: async () => {},
        randomDelay: () => 0,
        extractPage: async () => [{ a: '3' }, { a: '4' }],
        clickNext: async () => ({ ok: true, navigated: true }),
        scrollMore: async () => ({ ok: true, grew: true }),
        waitAfterNav: async () => {},
        shouldStop: () => false,
        onUpdate: capped,
      },
    )
    const last = capped.mock.calls.at(-1)?.[0] as { rows: Array<{ a: string }>; phase: string }
    expect(last.phase).toBe('done')
    expect(last.rows.length).toBeLessThanOrEqual(3)
  })

  it('navigates a URL pattern and honours cancel', async () => {
    const navigateUrl = vi.fn(async () => {})
    const onUpdate = vi.fn()
    await runScrapeJobLoop(
      {
        ...baseConfig,
        mode: 'urlPattern',
        urlPattern: 'https://shop.example/s?page={page}',
        delayMinMs: 0,
        delayMaxMs: 0,
        maxPages: 3,
      },
      [{ a: '1' }],
      {
        sleep: async () => {},
        randomDelay: () => 0,
        extractPage: async () => [{ a: '2' }],
        clickNext: async () => ({ ok: true }),
        scrollMore: async () => ({ ok: true, grew: true }),
        waitAfterNav: async () => {},
        navigateUrl,
        shouldStop: () => false,
        onUpdate,
      },
    )
    expect(navigateUrl).toHaveBeenCalledWith('https://shop.example/s?page=2')

    const cancelUpdate = vi.fn()
    await runScrapeJobLoop(
      { ...baseConfig, mode: 'click', nextSelector: 'a.next', delayMinMs: 0, delayMaxMs: 0 },
      [{ a: '1' }],
      {
        sleep: async () => {},
        randomDelay: () => 0,
        extractPage: async () => [{ a: '2' }],
        clickNext: async () => ({ ok: true }),
        scrollMore: async () => ({ ok: true, grew: true }),
        waitAfterNav: async () => {},
        shouldStop: () => false,
        shouldCancel: () => true,
        onUpdate: cancelUpdate,
      },
    )
    expect(cancelUpdate).toHaveBeenCalledWith(expect.objectContaining({ phase: 'cancelled' }))
  })
})
