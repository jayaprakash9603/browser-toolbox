// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { addedNodesNeedScan, createScanScheduler, type ScanReason, type ScanTimers } from '@/core/jobDetection'

/** Deterministic fake clock: timers fire only when advance() moves time past them. */
function fakeTimers() {
  let now = 0
  let nextId = 1
  const queue = new Map<number, { at: number; fn: () => void }>()
  const timers: ScanTimers = {
    now: () => now,
    setTimeout: (fn, ms) => {
      const id = nextId++
      queue.set(id, { at: now + ms, fn })
      return id
    },
    clearTimeout: (handle) => {
      queue.delete(handle as number)
    },
  }
  return {
    timers,
    advance(ms: number) {
      const target = now + ms
      for (;;) {
        const due = [...queue.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)
        if (due.length === 0) break
        const [id, task] = due[0]
        queue.delete(id)
        now = task.at
        task.fn()
      }
      now = target
    },
    get pendingCount() {
      return queue.size
    },
  }
}

describe('scan scheduler', () => {
  it('coalesces a burst of requests into one scan after the quiet window', () => {
    const clock = fakeTimers()
    const runs: ScanReason[][] = []
    const scheduler = createScanScheduler({ run: (r) => runs.push(r), quietMs: 650, maxWaitMs: 3000, timers: clock.timers })

    scheduler.request('DOM_MUTATION')
    clock.advance(300)
    scheduler.request('DOM_MUTATION')
    clock.advance(300)
    scheduler.request('ROUTE_CHANGE')
    expect(runs).toEqual([])
    clock.advance(649)
    expect(runs).toEqual([])
    clock.advance(1)
    expect(runs).toEqual([['DOM_MUTATION', 'ROUTE_CHANGE']])
  })

  it('forces a scan under continuous mutations so a noisy page is not starved', () => {
    const clock = fakeTimers()
    const runs: ScanReason[][] = []
    const scheduler = createScanScheduler({ run: (r) => runs.push(r), quietMs: 650, maxWaitMs: 3000, timers: clock.timers })

    // A request every 400ms never lets the quiet window expire on its own.
    for (let t = 0; t < 4000; t += 400) {
      scheduler.request('DOM_MUTATION')
      clock.advance(400)
    }
    expect(runs.length).toBeGreaterThanOrEqual(1)
    expect(runs.length).toBeLessThanOrEqual(2)
  })

  it('cancel drops pending work without running it', () => {
    const clock = fakeTimers()
    const runs: ScanReason[][] = []
    const scheduler = createScanScheduler({ run: (r) => runs.push(r), timers: clock.timers })
    scheduler.request('SETTINGS')
    expect(scheduler.isPending).toBe(true)
    scheduler.cancel()
    clock.advance(10_000)
    expect(runs).toEqual([])
    expect(scheduler.isPending).toBe(false)
    expect(clock.pendingCount).toBe(0)
  })

  it('runs again for requests that arrive after a scan completes', () => {
    const clock = fakeTimers()
    const runs: ScanReason[][] = []
    const scheduler = createScanScheduler({ run: (r) => runs.push(r), quietMs: 100, timers: clock.timers })
    scheduler.request('INITIAL')
    clock.advance(100)
    scheduler.request('ROUTE_CHANGE')
    clock.advance(100)
    expect(runs).toEqual([['INITIAL'], ['ROUTE_CHANGE']])
  })
})

describe('mutation pre-filter', () => {
  function el(html: string): Element {
    const wrap = document.createElement('div')
    wrap.innerHTML = html
    return wrap.firstElementChild as Element
  }

  it('ignores ad and ticker churn that adds no job-relevant elements', () => {
    expect(addedNodesNeedScan([el('<div class="ad-slot"><span>Sponsored</span></div>')])).toBe(false)
  })

  it('schedules when a job-relevant element is added directly or nested', () => {
    expect(addedNodesNeedScan([el('<a href="/jobs/1">Engineer</a>')])).toBe(true)
    expect(addedNodesNeedScan([el('<section><h2>Job Description</h2></section>')])).toBe(true)
    expect(addedNodesNeedScan([el('<div><form><input type="file"></form></div>')])).toBe(true)
  })

  it('ignores text nodes', () => {
    expect(addedNodesNeedScan([document.createTextNode('hello')])).toBe(false)
  })
})
