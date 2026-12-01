import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  backoffDelayMs,
  buildDebugSnapshot,
  buildFeedbackRecord,
  clampRetentionDays,
  DEFAULT_DETECTION_SETTINGS,
  DEFAULT_EVENT_RETENTION_DAYS,
  emptyEventQueue,
  enqueueEvent,
  isMonitoringAllowed,
  pruneBrowserEvents,
  QUEUE_MAX_ATTEMPTS,
  QUEUE_MAX_ITEMS,
  replayQueue,
  type PageDetectionResult,
  type SendOutcome,
} from '@/core/jobDetection'

const DAY = 24 * 60 * 60 * 1000

describe('backoff timing (Module 17)', () => {
  it('doubles from 2 seconds and caps at 10 minutes', () => {
    expect([1, 2, 3, 4].map(backoffDelayMs)).toEqual([2000, 4000, 8000, 16000])
    expect(backoffDelayMs(50)).toBe(10 * 60_000)
  })
})

describe('offline queue (Module 17)', () => {
  it('ignores a repeat of an idempotency key already queued', () => {
    let queue = emptyEventQueue<string>()
    queue = enqueueEvent(queue, 'evt-1', 'submit', 0)
    queue = enqueueEvent(queue, 'evt-1', 'submit again', 5)
    expect(queue.items).toHaveLength(1)
    expect(queue.items[0].payload).toBe('submit')
  })

  it('stays bounded and drops the oldest entries first', () => {
    let queue = emptyEventQueue<number>()
    for (let i = 0; i < QUEUE_MAX_ITEMS + 25; i++) queue = enqueueEvent(queue, `k${i}`, i, i)
    expect(queue.items).toHaveLength(QUEUE_MAX_ITEMS)
    expect(queue.items[0].payload).toBe(25)
  })

  it('replays in order and removes what was sent', async () => {
    let queue = emptyEventQueue<string>()
    queue = enqueueEvent(queue, 'a', 'first', 0)
    queue = enqueueEvent(queue, 'b', 'second', 0)
    const order: string[] = []
    const result = await replayQueue(queue, 0, async (payload): Promise<SendOutcome> => {
      order.push(payload)
      return { ok: true }
    })
    expect(order).toEqual(['first', 'second'])
    expect(result.sent).toEqual(['a', 'b'])
    expect(result.queue.items).toEqual([])
  })

  it('stops at a retriable failure, backs off, and keeps later events waiting', async () => {
    let queue = emptyEventQueue<string>()
    queue = enqueueEvent(queue, 'a', 'submit', 0)
    queue = enqueueEvent(queue, 'b', 'confirmation', 0)
    const attempted: string[] = []
    const result = await replayQueue(queue, 1000, async (payload): Promise<SendOutcome> => {
      attempted.push(payload)
      return { ok: false, retriable: true }
    })
    expect(attempted).toEqual(['submit'])
    expect(result.queue.items.map((i) => i.idempotencyKey)).toEqual(['a', 'b'])
    expect(result.queue.items[0].attempts).toBe(1)
    expect(result.queue.items[0].nextAttemptAt).toBe(1000 + 2000)
    // Not yet due: nothing is attempted, and the second event is not sent ahead of the first.
    const later = await replayQueue(result.queue, 2000, async (payload): Promise<SendOutcome> => {
      attempted.push(payload)
      return { ok: true }
    })
    expect(attempted).toEqual(['submit'])
    expect(later.sent).toEqual([])
  })

  it('drops a non-retriable failure without blocking later events', async () => {
    let queue = emptyEventQueue<string>()
    queue = enqueueEvent(queue, 'bad', 'malformed', 0)
    queue = enqueueEvent(queue, 'good', 'valid', 0)
    const result = await replayQueue(queue, 0, async (payload): Promise<SendOutcome> =>
      payload === 'malformed' ? { ok: false, retriable: false } : { ok: true },
    )
    expect(result.dropped).toEqual(['bad'])
    expect(result.sent).toEqual(['good'])
  })

  it('gives up after the maximum number of attempts', async () => {
    let queue = emptyEventQueue<string>()
    queue = enqueueEvent(queue, 'a', 'x', 0)
    let now = 0
    let dropped: string[] = []
    for (let i = 0; i < QUEUE_MAX_ATTEMPTS + 1 && queue.items.length > 0; i++) {
      now = queue.items[0]?.nextAttemptAt ?? now
      const result = await replayQueue(queue, now, async (): Promise<SendOutcome> => ({ ok: false, retriable: true }))
      queue = result.queue
      dropped = [...dropped, ...result.dropped]
    }
    expect(dropped).toEqual(['a'])
    expect(queue.items).toEqual([])
  })
})

const DETECTION = {
  rulesVersion: '2026.12.01-1',
  pageType: 'JOB_DETAIL',
  band: 'HIGH',
  popupAction: 'SHOW_SAVE_JOB_PROMPT',
  scores: { portal: 80, listing: 10, detail: 88 },
  positiveSignals: ['json_ld_jobposting', 'Senior Backend Engineer at Acme in Pune with secret salary text'],
  negativeSignals: ['search_engine_results'],
} as unknown as PageDetectionResult

describe('debug snapshot (Module 22)', () => {
  it('holds counts and rule IDs only; free-text signals are dropped', () => {
    const snapshot = buildDebugSnapshot({
      detection: DETECTION,
      durationsMs: { classify: 12.4, 'bad key with spaces': 5 },
      aiFallbackUsed: false,
      extractedFieldCount: 7,
    })
    const serialized = JSON.stringify(snapshot)
    expect(snapshot.positiveRuleIds).toEqual(['json_ld_jobposting'])
    expect(snapshot.negativeRuleIds).toEqual(['search_engine_results'])
    expect(snapshot.durationsMs).toEqual({ classify: 12 })
    expect(serialized).not.toContain('Acme')
    expect(serialized).not.toContain('secret salary')
  })
})

describe('feedback (Module 20)', () => {
  it('records the page location without its query string', () => {
    const record = buildFeedbackRecord(
      'NOT_JOB_PAGE',
      { url: 'https://jobs.example.com/job/42?token=abc&email=x@y.z', pageType: 'JOB_DETAIL', rulesVersion: '2026.12.01-1' },
      1000,
    )
    expect(record).toEqual({
      kind: 'NOT_JOB_PAGE',
      pageLocator: 'https://jobs.example.com/job/42',
      pageType: 'JOB_DETAIL',
      rulesVersion: '2026.12.01-1',
      recordedAt: 1000,
    })
  })

  it('rejects unknown feedback kinds and malformed URLs', () => {
    expect(buildFeedbackRecord('MAKE_IT_SO' as never, { url: 'https://a.b/', pageType: 'x', rulesVersion: 'v' }, 0)).toBeNull()
    expect(buildFeedbackRecord('LISTING_PAGE', { url: 'not a url', pageType: 'x', rulesVersion: 'v' }, 0)).toBeNull()
  })

  it('feedback code never imports or writes rule files', () => {
    const source = readFileSync(resolve(__dirname, '../src/core/jobDetection/diagnostics.ts'), 'utf8')
    expect(source).not.toMatch(/from\s+['"]\.\/(pageRules|portals|portalRegistry)['"]/)
    expect(source).not.toMatch(/rules\/portals\.json/)
    expect(source).not.toMatch(/writeFile|localStorage|chrome\.storage/)
  })
})

describe('monitoring and retention (Module 23)', () => {
  const settings = { ...DEFAULT_DETECTION_SETTINGS, blockedDomains: ['private.example'] }

  it('stops monitoring when the master switch is off', () => {
    expect(isMonitoringAllowed({ ...settings, enabled: false }, 'https://boards.greenhouse.io/acme/jobs/1')).toBe(false)
  })

  it('blocks a domain and its subdomains, but not look-alike hosts', () => {
    expect(isMonitoringAllowed(settings, 'https://careers.private.example/job/1')).toBe(false)
    expect(isMonitoringAllowed(settings, 'https://private.example/job/1')).toBe(false)
    expect(isMonitoringAllowed(settings, 'https://notprivate.example/job/1')).toBe(true)
    expect(isMonitoringAllowed(settings, 'not a url')).toBe(false)
  })

  it('clamps retention and prunes events older than the window', () => {
    expect(clampRetentionDays(0)).toBe(1)
    expect(clampRetentionDays(10_000)).toBe(365)
    expect(clampRetentionDays(Number.NaN)).toBe(DEFAULT_EVENT_RETENTION_DAYS)
    const now = 100 * DAY
    const kept = pruneBrowserEvents([{ createdAt: now - 40 * DAY }, { createdAt: now - 2 * DAY }], 30, now)
    expect(kept).toEqual([{ createdAt: now - 2 * DAY }])
  })
})
