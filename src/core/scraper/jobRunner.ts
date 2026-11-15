import { applyUrlPattern } from './pagination'
import { mergeRowsCapped } from './dedupe'
import type { ScrapeConfig, ScrapeJobPhase, ScrapeRow } from './types'

export const SCRAPER_ROW_CAP = 50_000

export interface JobRunnerDeps {
  sleep: (ms: number) => Promise<void>
  randomDelay: (min: number, max: number) => number
  extractPage: () => Promise<ScrapeRow[]>
  clickNext: () => Promise<{ ok: boolean; navigated?: boolean; grew?: boolean }>
  scrollMore: () => Promise<{ ok: boolean; grew: boolean }>
  waitAfterNav: () => Promise<void>
  clickLoadMore?: () => Promise<{ ok: boolean; grew: boolean }>
  clickNumbered?: (page: number) => Promise<{ ok: boolean; navigated?: boolean }>
  navigateUrl?: (url: string) => Promise<void>
  onUpdate: (patch: {
    phase: ScrapeJobPhase
    pages: number
    rows: ScrapeRow[]
    error?: string
    warning?: string
    duplicatesSkipped?: number
  }) => void
  shouldStop: () => boolean
  shouldPause?: () => boolean
  shouldCancel?: () => boolean
}

export interface JobRunnerOptions {
  startPages?: number
  startedAt?: number
}

function fingerprint(r: ScrapeRow[]): string {
  return r.length ? JSON.stringify(r[r.length - 1]) : ''
}

export async function runScrapeJobLoop(
  config: ScrapeConfig,
  initialRows: ScrapeRow[],
  deps: JobRunnerDeps,
  options: JobRunnerOptions = {},
): Promise<void> {
  let rows = [...initialRows]
  let pages = options.startPages ?? 1
  let scrollStall = 0
  let lastFingerprint = ''
  let duplicatesSkipped = 0
  const startedAt = options.startedAt ?? Date.now()
  const rowCap = Math.min(config.maxRows ?? SCRAPER_ROW_CAP, SCRAPER_ROW_CAP)
  const retryCount = Math.max(0, config.retryCount ?? 0)

  const halt = (): ScrapeJobPhase | null => {
    if (deps.shouldCancel?.()) return 'cancelled'
    if (deps.shouldStop()) return 'stopped'
    if (deps.shouldPause?.()) return 'paused'
    return null
  }

  const timedOut = () =>
    typeof config.maxDurationMs === 'number' && config.maxDurationMs > 0 && Date.now() - startedAt >= config.maxDurationMs

  deps.onUpdate({ phase: pages > 1 ? 'resuming' : 'extracting', pages, rows, duplicatesSkipped })

  const extractWithRetry = async (): Promise<ScrapeRow[]> => {
    let lastError: unknown
    for (let attempt = 0; attempt <= retryCount; attempt++) {
      try {
        return await deps.extractPage()
      } catch (error) {
        lastError = error
        if (attempt < retryCount) await deps.sleep(400)
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Extract failed')
  }

  while (!halt()) {
    if (pages >= config.maxPages || rows.length >= rowCap || timedOut()) {
      deps.onUpdate({
        phase: 'done',
        pages,
        rows: rows.slice(0, rowCap),
        warning: timedOut() ? 'Stopped: maximum duration reached.' : undefined,
        duplicatesSkipped,
      })
      return
    }

    if (config.mode === 'none') {
      deps.onUpdate({ phase: 'done', pages, rows, duplicatesSkipped })
      return
    }

    deps.onUpdate({ phase: 'waiting', pages, rows, duplicatesSkipped })
    const min = Math.max(0, Math.min(config.delayMinMs, config.delayMaxMs))
    const max = Math.max(min, config.delayMaxMs)
    const delay = deps.randomDelay(min, max)
    await deps.sleep(delay)

    const paused = halt()
    if (paused) {
      deps.onUpdate({ phase: paused, pages, rows, duplicatesSkipped })
      return
    }

    deps.onUpdate({ phase: 'paginating', pages, rows, duplicatesSkipped })

    try {
      if (config.mode === 'scroll') {
        const { ok, grew } = await deps.scrollMore()
        if (!ok || !grew) {
          scrollStall += 1
          if (scrollStall >= 2) {
            deps.onUpdate({ phase: 'done', pages, rows, duplicatesSkipped })
            return
          }
          continue
        }
        scrollStall = 0
        await deps.waitAfterNav()
      } else if (config.mode === 'loadMore') {
        const loader = deps.clickLoadMore ?? deps.clickNext
        const result = await loader()
        const grew = 'grew' in result ? Boolean(result.grew) : result.ok
        if (!result.ok || !grew) {
          deps.onUpdate({ phase: 'done', pages, rows, duplicatesSkipped })
          return
        }
        await deps.waitAfterNav()
      } else if (config.mode === 'numbered') {
        const nextPage = pages + 1
        const result = await deps.clickNumbered?.(nextPage)
        if (!result?.ok) {
          deps.onUpdate({ phase: 'done', pages, rows, duplicatesSkipped })
          return
        }
        if (result.navigated) await deps.waitAfterNav()
        else await deps.sleep(600)
      } else if (config.mode === 'urlPattern' && config.urlPattern) {
        if (!deps.navigateUrl) {
          deps.onUpdate({ phase: 'done', pages, rows, warning: 'URL pattern navigation is not available.', duplicatesSkipped })
          return
        }
        const url = applyUrlPattern(config.urlPattern, pages + 1)
        await deps.navigateUrl(url)
        await deps.waitAfterNav()
      } else if (config.mode === 'click' && config.nextSelector) {
        const { ok, navigated } = await deps.clickNext()
        if (!ok) {
          deps.onUpdate({ phase: 'done', pages, rows, duplicatesSkipped })
          return
        }
        if (navigated) await deps.waitAfterNav()
        else await deps.sleep(600)
      } else {
        deps.onUpdate({ phase: 'done', pages, rows, duplicatesSkipped })
        return
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Pagination failed'
      if (config.stopOnError) {
        deps.onUpdate({ phase: 'error', pages, rows, error: message, duplicatesSkipped })
        return
      }
      deps.onUpdate({ phase: 'done', pages, rows, warning: message, duplicatesSkipped })
      return
    }

    const pausedAfterNav = halt()
    if (pausedAfterNav) {
      deps.onUpdate({ phase: pausedAfterNav, pages, rows, duplicatesSkipped })
      return
    }

    deps.onUpdate({ phase: 'extracting', pages: pages + 1, rows, duplicatesSkipped })
    let batch: ScrapeRow[]
    try {
      batch = await extractWithRetry()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Extract failed'
      deps.onUpdate({
        phase: config.stopOnError ? 'error' : 'done',
        pages,
        rows,
        error: config.stopOnError ? message : undefined,
        warning: config.stopOnError ? undefined : message,
        duplicatesSkipped,
      })
      return
    }
    const fp = fingerprint(batch)
    if (fp && fp === lastFingerprint && (config.mode === 'click' || config.mode === 'numbered' || config.mode === 'urlPattern')) {
      deps.onUpdate({ phase: 'done', pages, rows, warning: 'Stopped: repeated page detected.', duplicatesSkipped })
      return
    }
    lastFingerprint = fp
    const before = rows.length
    const merged = mergeRowsCapped(rows, batch, rowCap, config.dedupeStrategy ?? 'row')
    rows = merged.rows
    duplicatesSkipped += Math.max(0, before + batch.length - rows.length)
    pages += 1
    deps.onUpdate({
      phase: 'extracting',
      pages,
      rows,
      warning: merged.warning,
      duplicatesSkipped,
    })
    if (rows.length >= rowCap) {
      deps.onUpdate({
        phase: 'done',
        pages,
        rows,
        warning: merged.warning ?? `Row limit reached (${rowCap.toLocaleString()}).`,
        duplicatesSkipped,
      })
      return
    }
  }

  const end = halt() ?? 'stopped'
  deps.onUpdate({ phase: end, pages, rows, duplicatesSkipped })
}
