import { runScrapeJobLoop } from '@/core/scraper/jobRunner'
import { SCRAPER_JOB_KEY_PREFIX, scraperJobKey } from '@/core/scraper/keys'
import type { ScrapeJobState, ScrapeRow } from '@/core/scraper/types'
import { registerMessageHandler } from '@/core/messaging'
import type { ExtensionMessage } from '@/core/messaging/types'
import { ensureContentScriptInTab } from '@/chrome/contentScriptClient'

const activeJobs = new Map<number, { stop: () => void; pause: () => void; cancel: () => void }>()

async function loadJob(tabId: number): Promise<ScrapeJobState | null> {
  const key = scraperJobKey(tabId)
  const data = await chrome.storage.session.get(key)
  return (data[key] as ScrapeJobState | undefined) ?? null
}

async function saveJob(state: ScrapeJobState): Promise<void> {
  await chrome.storage.session.set({ [scraperJobKey(state.tabId)]: state })
}

async function sendTab<T>(tabId: number, message: ExtensionMessage): Promise<T> {
  await ensureContentScriptInTab(tabId)
  const response = (await chrome.tabs.sendMessage(tabId, message)) as {
    ok: boolean
    data?: T
    error?: string
  }
  if (!response?.ok) throw new Error(response?.error ?? 'Tab message failed.')
  return response.data as T
}

function waitTabComplete(tabId: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener)
      resolve()
    }, timeoutMs)
    const listener = (id: number, info: { status?: string }) => {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer)
        chrome.tabs.onUpdated.removeListener(listener)
        resolve()
      }
    }
    chrome.tabs.onUpdated.addListener(listener)
  })
}

function launchJob(state: ScrapeJobState, startPages: number): void {
  const { tabId, config } = state
  activeJobs.get(tabId)?.stop()
  let stopped = false
  let paused = false
  let cancelled = false
  const stop = () => {
    stopped = true
  }
  const pause = () => {
    paused = true
  }
  const cancel = () => {
    cancelled = true
    stopped = true
  }
  activeJobs.set(tabId, { stop, pause, cancel })

  void runScrapeJobLoop(
    config,
    state.rows,
    {
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      randomDelay: (min, max) => min + Math.random() * (max - min),
      extractPage: async () => {
        const tab = await chrome.tabs.get(tabId).catch(() => undefined)
        if (!tab) throw new Error('The tab was closed.')
        const timeoutMs = config.extractionTimeoutMs ?? config.maxWaitMs
        const work = sendTab<{ rows: ScrapeRow[]; rawRows?: ScrapeRow[] }>(tabId, {
          type: 'SCRAPER_EXTRACT',
          config,
        }).then((data) => data.rows)
        if (!timeoutMs || timeoutMs <= 0) return work
        let timer: ReturnType<typeof setTimeout> | undefined
        const timeout = new Promise<ScrapeRow[]>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Extraction timed out on this page.')), timeoutMs)
        })
        try {
          return await Promise.race([work, timeout])
        } finally {
          if (timer) clearTimeout(timer)
        }
      },
      clickNext: async () => {
        if (!config.nextSelector) return { ok: false }
        return sendTab(tabId, {
          type: 'SCRAPER_NEXT',
          selector: config.nextSelector,
          rowSelector: config.rowSelector,
          maxWaitMs: config.maxWaitMs,
        })
      },
      scrollMore: async () =>
        sendTab(tabId, {
          type: 'SCRAPER_SCROLL',
          rowSelector: config.rowSelector,
          maxWaitMs: config.maxWaitMs,
        }),
      clickLoadMore: async () => {
        if (!config.nextSelector) return { ok: false, grew: false }
        return sendTab(tabId, {
          type: 'SCRAPER_LOAD_MORE',
          selector: config.nextSelector,
          rowSelector: config.rowSelector,
          maxWaitMs: config.maxWaitMs,
        })
      },
      clickNumbered: async (page) =>
        sendTab(tabId, {
          type: 'SCRAPER_NUMBERED',
          page,
          rowSelector: config.rowSelector,
          maxWaitMs: config.maxWaitMs,
        }),
      navigateUrl: async (url) => {
        await chrome.tabs.update(tabId, { url })
        await waitTabComplete(tabId, config.maxWaitMs)
      },
      waitAfterNav: async () => {
        await waitTabComplete(tabId, config.maxWaitMs)
        await ensureContentScriptInTab(tabId)
        await sendTab(tabId, {
          type: 'SCRAPER_WAIT_DATA',
          rowSelector: config.waitForSelector || config.rowSelector,
          maxWaitMs: config.maxWaitMs,
        })
      },
      shouldStop: () => stopped,
      shouldPause: () => paused,
      shouldCancel: () => cancelled,
      onUpdate: async (patch) => {
        const cur = (await loadJob(tabId)) ?? state
        const next: ScrapeJobState = {
          ...cur,
          ...patch,
          rowCount: patch.rows.length,
          updatedAt: Date.now(),
        }
        await saveJob(next)
      },
    },
    { startPages, startedAt: state.startedAt },
  ).finally(() => {
    activeJobs.delete(tabId)
  })
}

function recoverInterruptedJobs(): void {
  void chrome.storage.session.get(null).then((all) => {
    for (const [key, value] of Object.entries(all)) {
      if (!key.startsWith(SCRAPER_JOB_KEY_PREFIX)) continue
      const job = value as ScrapeJobState
      if (!job?.tabId) continue
      if (['extracting', 'paginating', 'waiting', 'preparing', 'resuming'].includes(job.phase)) {
        launchJob(job, job.pages || 1)
      }
    }
  })
}

export function registerScraperJobHandlers(): void {
  chrome.tabs.onRemoved.addListener((tabId) => {
    activeJobs.get(tabId)?.cancel()
    activeJobs.delete(tabId)
    void loadJob(tabId).then((prev) => {
      if (!prev) return
      if (!['extracting', 'paginating', 'waiting', 'preparing', 'resuming', 'paused'].includes(prev.phase)) return
      void saveJob({
        ...prev,
        phase: 'cancelled',
        error: 'The tab was closed.',
        updatedAt: Date.now(),
      })
    })
  })
  recoverInterruptedJobs()

  registerMessageHandler('SCRAPER_JOB_GET', async (message) => {
    const tabId = (message as Extract<ExtensionMessage, { type: 'SCRAPER_JOB_GET' }>).tabId
    return (await loadJob(tabId)) ?? { phase: 'idle' as const }
  })

  registerMessageHandler('SCRAPER_JOB_STOP', async (message) => {
    const tabId = (message as Extract<ExtensionMessage, { type: 'SCRAPER_JOB_STOP' }>).tabId
    activeJobs.get(tabId)?.stop()
    activeJobs.delete(tabId)
    const prev = await loadJob(tabId)
    if (prev) {
      await saveJob({ ...prev, phase: 'stopped', updatedAt: Date.now() })
    }
    return { ok: true }
  })

  registerMessageHandler('SCRAPER_JOB_CANCEL', async (message) => {
    const tabId = (message as Extract<ExtensionMessage, { type: 'SCRAPER_JOB_CANCEL' }>).tabId
    activeJobs.get(tabId)?.cancel()
    activeJobs.delete(tabId)
    const prev = await loadJob(tabId)
    if (prev) {
      await saveJob({ ...prev, phase: 'cancelled', updatedAt: Date.now() })
    }
    return { ok: true }
  })

  registerMessageHandler('SCRAPER_JOB_PAUSE', async (message) => {
    const tabId = (message as Extract<ExtensionMessage, { type: 'SCRAPER_JOB_PAUSE' }>).tabId
    activeJobs.get(tabId)?.pause()
    const prev = await loadJob(tabId)
    if (prev && prev.phase !== 'paused') {
      await saveJob({ ...prev, phase: 'paused', updatedAt: Date.now() })
    }
    return { ok: true }
  })

  registerMessageHandler('SCRAPER_JOB_RESUME', async (message) => {
    const tabId = (message as Extract<ExtensionMessage, { type: 'SCRAPER_JOB_RESUME' }>).tabId
    const prev = await loadJob(tabId)
    if (!prev) return { ok: false }
    const next: ScrapeJobState = { ...prev, phase: 'resuming', updatedAt: Date.now() }
    await saveJob(next)
    launchJob(next, prev.pages)
    return { ok: true }
  })

  registerMessageHandler('SCRAPER_JOB_START', async (message) => {
    const m = message as Extract<ExtensionMessage, { type: 'SCRAPER_JOB_START' }>
    const { tabId, config } = m
    const initialRows = m.rows ?? []
    const state: ScrapeJobState = {
      tabId,
      phase: 'extracting',
      pages: m.startPages ?? 1,
      rowCount: initialRows.length,
      rows: initialRows,
      config,
      startedAt: Date.now(),
      updatedAt: Date.now(),
    }
    await saveJob(state)
    launchJob(state, m.startPages ?? 1)
    return { ok: true }
  })
}
