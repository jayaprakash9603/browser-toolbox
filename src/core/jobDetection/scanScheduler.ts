/**
 * Debounced, coalescing scan scheduler for page analysis.
 *
 * - Many requests within the quiet window produce one scan.
 * - A continuously mutating page still gets scanned: a scan is forced `maxWaitMs`
 *   after the first pending request, so a noisy SPA cannot starve detection.
 * - Pure timing logic; timers are injected so it is testable without a browser.
 */

export type ScanReason = 'INITIAL' | 'DOM_MUTATION' | 'ROUTE_CHANGE' | 'SETTINGS' | 'MANUAL' | 'FORM_FILL'

export interface ScanTimers {
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
  now(): number
}

export interface ScanSchedulerOptions {
  run: (reasons: ScanReason[]) => void
  quietMs?: number
  maxWaitMs?: number
  timers?: ScanTimers
}

export interface ScanScheduler {
  request(reason: ScanReason): void
  cancel(): void
  readonly isPending: boolean
}

export const DEFAULT_QUIET_MS = 650
export const DEFAULT_MAX_WAIT_MS = 3000

const BROWSER_TIMERS: ScanTimers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
  now: () => Date.now(),
}

export function createScanScheduler(options: ScanSchedulerOptions): ScanScheduler {
  const quietMs = options.quietMs ?? DEFAULT_QUIET_MS
  const maxWaitMs = Math.max(quietMs, options.maxWaitMs ?? DEFAULT_MAX_WAIT_MS)
  const timers = options.timers ?? BROWSER_TIMERS

  const pending = new Set<ScanReason>()
  let handle: unknown = null
  let firstRequestAt: number | null = null

  function fire(): void {
    handle = null
    firstRequestAt = null
    const reasons = [...pending]
    pending.clear()
    if (reasons.length > 0) options.run(reasons)
  }

  return {
    request(reason: ScanReason): void {
      pending.add(reason)
      const now = timers.now()
      if (firstRequestAt === null) firstRequestAt = now
      const deadline = firstRequestAt + maxWaitMs
      const delay = Math.max(0, Math.min(quietMs, deadline - now))
      if (handle !== null) timers.clearTimeout(handle)
      handle = timers.setTimeout(fire, delay)
    },
    cancel(): void {
      if (handle !== null) timers.clearTimeout(handle)
      handle = null
      firstRequestAt = null
      pending.clear()
    },
    get isPending(): boolean {
      return handle !== null
    },
  }
}

/** Elements whose presence in newly added DOM means job-relevant content may have appeared. */
const JOB_SIGNAL_SELECTOR = [
  'a[href]',
  'h1',
  'h2',
  'h3',
  'form',
  'input[type="file"]',
  'button',
  '[role="button"]',
  'script[type="application/ld+json"]',
  '[data-job-id]',
].join(',')

const ELEMENT_NODE = 1
const MAX_NODES_CHECKED = 200

/**
 * Cheap pre-filter for MutationObserver records: true only when added nodes contain
 * elements that could be job content. Avoids a full analysis for ad or ticker churn.
 */
export function addedNodesNeedScan(nodes: Iterable<Node>): boolean {
  let checked = 0
  for (const node of nodes) {
    if (++checked > MAX_NODES_CHECKED) return true
    if (node.nodeType !== ELEMENT_NODE) continue
    const el = node as Element
    if (el.matches(JOB_SIGNAL_SELECTOR) || el.querySelector(JOB_SIGNAL_SELECTOR)) return true
  }
  return false
}
