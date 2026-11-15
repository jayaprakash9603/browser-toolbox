import { describe, expect, it } from 'vitest'

import { STORAGE_KEYS } from '@/core/constants'
import type { ScrapeTemplate } from '@/core/scraper'
import {
  deleteHistoryEntry,
  deleteTemplate,
  duplicateTemplate,
  exportTemplatesJson,
  loadHistory,
  loadTemplates,
  parseImportedTemplates,
  saveHistoryEntry,
  upsertTemplate,
} from '@/tools/data/data-scraper/persistence'

const sample = {
  name: 'Amazon search',
  domain: 'amazon.com',
  rowSelector: '.s-result-item',
  columns: [{ key: 't', label: 'Title', relativeSelector: 'h2', attr: 'text' as const }],
  pagination: { mode: 'click' as const, nextSelector: 'a.next', maxPages: 10 },
  advanced: {
    delayMinMs: 1200,
    delayMaxMs: 2800,
    maxWaitMs: 15000,
  },
}

describe('scraper templates and history', () => {
  it('saves, loads, duplicates, and deletes templates', async () => {
    await chrome.storage.local.set({ [STORAGE_KEYS.dataScraperTemplates]: [] })
    const created = await upsertTemplate(sample)
    expect(created.id).toBeTruthy()
    expect((await loadTemplates())[0]?.name).toBe('Amazon search')
    const copy = await duplicateTemplate(created.id)
    expect(copy?.name).toContain('copy')
    expect((await loadTemplates()).length).toBe(2)
    await deleteTemplate(created.id)
    expect((await loadTemplates()).some((t) => t.id === created.id)).toBe(false)
  })

  it('round-trips import/export json', async () => {
    const json = await exportTemplatesJson([
      {
        ...sample,
        id: 't1',
        createdAt: 1,
        updatedAt: 1,
      } satisfies ScrapeTemplate,
    ])
    const parsed = parseImportedTemplates(json)
    expect(parsed[0]?.rowSelector).toBe('.s-result-item')
  })

  it('stores history snapshots and lists them', async () => {
    await chrome.storage.local.set({ [STORAGE_KEYS.dataScraperHistory]: [] })
    await saveHistoryEntry({
      url: 'https://amazon.com/s?k=watch',
      domain: 'amazon.com',
      timestamp: Date.now(),
      rowCount: 2,
      pages: 1,
      columns: [{ key: 't', label: 'Title' }],
      durationMs: 1200,
      status: 'success',
      rows: [{ t: 'A' }, { t: 'B' }],
    })
    const list = await loadHistory()
    expect(list[0]?.rowCount).toBe(2)
    expect(list[0]?.rows?.[0]?.t).toBe('A')
    await deleteHistoryEntry(list[0]!.id)
    expect(await loadHistory()).toHaveLength(0)
  })

  it('falls back to a slim snapshot when storage quota is exceeded', async () => {
    await chrome.storage.local.set({ [STORAGE_KEYS.dataScraperHistory]: [] })
    const original = chrome.storage.local.set
    let attempts = 0
    chrome.storage.local.set = (async (items: Record<string, unknown>) => {
      attempts += 1
      if (attempts === 1) throw new Error('QUOTA_BYTES quota exceeded')
      return original(items)
    }) as typeof chrome.storage.local.set
    try {
      await saveHistoryEntry({
        url: 'https://shop.example/s',
        domain: 'shop.example',
        timestamp: Date.now(),
        rowCount: 400,
        pages: 2,
        columns: [{ key: 't', label: 'Title' }],
        durationMs: 10,
        status: 'success',
        rows: Array.from({ length: 400 }, (_, i) => ({ t: `Item ${i}` })),
      })
      const list = await loadHistory()
      expect(list[0]?.rows?.length).toBeLessThanOrEqual(200)
    } finally {
      chrome.storage.local.set = original
    }
  })
})
