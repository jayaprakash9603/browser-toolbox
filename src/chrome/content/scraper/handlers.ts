import type { ExtensionMessage } from '@/core/messaging/types'
import {
  detectAtIndex,
  detectCandidates,
  extractAllRowsDetailed,
  sampleColumnValue,
  bestNextSelector,
  bestLoadMoreSelector,
  validateCssSelector,
  type ScrapeColumn,
  type ScrapeConfig,
} from '@/core/scraper'

import { cancelScraperPick, startScraperPick } from './picker'
import { clickLoadMore, clickNextButton, clickNumberedPage, scrollForMore } from './paginate'
import { clearHighlights, highlightRows } from './session'
import { waitForDataQuiet, waitForLazyImages } from './waitForData'

type SendResponse = (response: { ok: true; data: unknown } | { ok: false; error: string }) => void

/** Page-level scraper messages. Job coordination stays in the service worker. */
export function isScraperPageMessage(type: string): boolean {
  return type.startsWith('SCRAPER_') && !type.startsWith('SCRAPER_JOB_')
}

export function handleScraperMessage(
  raw: ExtensionMessage,
  sendResponse: SendResponse,
): boolean | void {
  switch (raw.type) {
    case 'SCRAPER_DETECT': {
      try {
        const index = (raw as { candidateIndex?: number }).candidateIndex ?? 0
        const candidates = detectCandidates()
        const candidate = candidates[index] ?? detectAtIndex(index)
        if (!candidate) {
          sendResponse({
            ok: false,
            error:
              'No repeating table or list found. Try Pick rows on one item, or scroll so more results load.',
          })
          return false
        }
        highlightRows(candidate.rowSelector, candidate.containerSelector)
        sendResponse({
          ok: true,
          data: {
            candidate,
            candidates,
            candidateIndex: index,
            candidateCount: candidates.length,
          },
        })
      } catch (e) {
        sendResponse({
          ok: false,
          error: e instanceof Error ? e.message : 'Auto-detect failed on this page.',
        })
      }
      return false
    }
    case 'SCRAPER_EXTRACT': {
      const config = (raw as { config: ScrapeConfig }).config
      void (async () => {
        try {
          if (config.scrollBeforeExtract) {
            window.scrollTo?.({ top: document.documentElement.scrollHeight / 3, behavior: 'instant' })
          }
          if (config.waitForImages) {
            await waitForLazyImages(config.rowSelector, config.maxWaitMs)
          }
          const detailed = extractAllRowsDetailed(config.rowSelector, config.columns)
          sendResponse({ ok: true, data: { rows: detailed.rows, rawRows: detailed.rawRows } })
        } catch (e) {
          sendResponse({
            ok: false,
            error: e instanceof Error ? e.message : 'Extract failed.',
          })
        }
      })()
      return true
    }
    case 'SCRAPER_HIGHLIGHT': {
      const { rowSelector, containerSelector } = raw as {
        rowSelector: string
        containerSelector?: string
      }
      const count = highlightRows(rowSelector, containerSelector)
      sendResponse({ ok: true, data: { count } })
      return false
    }
    case 'SCRAPER_CLEAR':
      clearHighlights()
      sendResponse({ ok: true, data: { cleared: true } })
      return false
    case 'SCRAPER_PICK_START': {
      const { mode, rowSelector } = raw as {
        mode: 'row' | 'column' | 'next'
        rowSelector?: string
      }
      startScraperPick(mode, rowSelector)
      sendResponse({ ok: true, data: { active: true } })
      return false
    }
    case 'SCRAPER_PICK_CANCEL':
      cancelScraperPick()
      sendResponse({ ok: true, data: { active: false } })
      return false
    case 'SCRAPER_SUGGEST_NEXT':
      sendResponse({
        ok: true,
        data: { selector: bestNextSelector(), loadMoreSelector: bestLoadMoreSelector() },
      })
      return false
    case 'SCRAPER_ROW_COUNT': {
      const { rowSelector } = raw as { rowSelector: string }
      const result = validateCssSelector(rowSelector)
      sendResponse({ ok: true, data: result })
      return false
    }
    case 'SCRAPER_TEST_SELECTOR': {
      const { selector, rowSelector, column } = raw as {
        selector: string
        rowSelector?: string
        column?: ScrapeColumn
      }
      try {
        if (column && rowSelector) {
          const sample = sampleColumnValue(rowSelector, { ...column, relativeSelector: selector || column.relativeSelector })
          sendResponse({
            ok: true,
            data: { ok: true, count: sample.count, samples: sample.sample ? [sample.sample] : [] },
          })
          return false
        }
        if (rowSelector && selector) {
          const rows = [...document.querySelectorAll(rowSelector)]
          let matched = 0
          const samples: string[] = []
          for (const row of rows) {
            const el = selector === '*' ? row : row.querySelector(selector)
            if (el) {
              matched += 1
              if (samples.length < 3) {
                const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
                if (text) samples.push(text.slice(0, 160))
              }
            }
          }
          sendResponse({ ok: true, data: { ok: true, count: matched, samples } })
          return false
        }
        const result = validateCssSelector(selector)
        const samples: string[] = []
        if (result.ok && result.count) {
          document.querySelectorAll(selector).forEach((el, i) => {
            if (i >= 3) return
            const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
            if (text) samples.push(text.slice(0, 160))
          })
        }
        sendResponse({ ok: true, data: { ...result, samples } })
      } catch (e) {
        sendResponse({
          ok: true,
          data: {
            ok: false,
            count: 0,
            samples: [],
            error: e instanceof Error ? e.message : 'Invalid selector',
          },
        })
      }
      return false
    }
    case 'SCRAPER_WAIT_DATA': {
      const { rowSelector, maxWaitMs } = raw as { rowSelector: string; maxWaitMs: number }
      void waitForDataQuiet(rowSelector, maxWaitMs).then(() =>
        sendResponse({ ok: true, data: { ready: true } }),
      )
      return true
    }
    case 'SCRAPER_NEXT': {
      const { selector, rowSelector, maxWaitMs } = raw as {
        selector: string
        rowSelector: string
        maxWaitMs: number
      }
      void clickNextButton(selector, rowSelector, maxWaitMs).then((result) =>
        sendResponse({ ok: true, data: result }),
      )
      return true
    }
    case 'SCRAPER_SCROLL': {
      const { rowSelector, maxWaitMs } = raw as { rowSelector: string; maxWaitMs: number }
      void scrollForMore(rowSelector, maxWaitMs).then((result) =>
        sendResponse({ ok: true, data: result }),
      )
      return true
    }
    case 'SCRAPER_LOAD_MORE': {
      const { selector, rowSelector, maxWaitMs } = raw as {
        selector: string
        rowSelector: string
        maxWaitMs: number
      }
      void clickLoadMore(selector, rowSelector, maxWaitMs).then((result) =>
        sendResponse({ ok: true, data: result }),
      )
      return true
    }
    case 'SCRAPER_NUMBERED': {
      const { page, rowSelector, maxWaitMs } = raw as {
        page: number
        rowSelector: string
        maxWaitMs: number
      }
      void clickNumberedPage(page, rowSelector, maxWaitMs).then((result) =>
        sendResponse({ ok: true, data: result }),
      )
      return true
    }
    default:
      return false
  }
}
