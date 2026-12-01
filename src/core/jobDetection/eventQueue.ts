/**
 * Phase 10 — bounded offline queue with idempotent keys and exponential backoff.
 *
 * Browser events that fail to reach the backend are kept here and replayed later.
 * The queue is a plain value: every operation returns a new queue, so the storage
 * layer (chrome.storage in production) can persist it after each change.
 * Each event carries an idempotency key; the backend ignores a repeat of a key it has
 * already stored, so replaying after a timeout cannot create a duplicate.
 */

export const QUEUE_MAX_ITEMS = 200
export const BACKOFF_BASE_MS = 2_000
export const BACKOFF_MAX_MS = 10 * 60_000
export const QUEUE_MAX_ATTEMPTS = 8

export interface QueuedEvent<T = unknown> {
  idempotencyKey: string
  payload: T
  enqueuedAt: number
  attempts: number
  nextAttemptAt: number
}

export interface EventQueue<T = unknown> {
  items: QueuedEvent<T>[]
}

export function emptyEventQueue<T = unknown>(): EventQueue<T> {
  return { items: [] }
}

/** Exponential backoff: 2s, 4s, 8s … capped at 10 minutes. `attempt` starts at 1 for the first retry. */
export function backoffDelayMs(attempt: number): number {
  const safe = Math.max(1, Math.floor(attempt))
  const delay = BACKOFF_BASE_MS * 2 ** (safe - 1)
  return Math.min(BACKOFF_MAX_MS, delay)
}

/**
 * Adds an event. A key already in the queue is ignored (no duplicate rows).
 * When the queue is full the oldest item is dropped, so the queue stays bounded.
 */
export function enqueueEvent<T>(queue: EventQueue<T>, idempotencyKey: string, payload: T, now: number): EventQueue<T> {
  if (queue.items.some((item) => item.idempotencyKey === idempotencyKey)) return queue
  const next: QueuedEvent<T> = { idempotencyKey, payload, enqueuedAt: now, attempts: 0, nextAttemptAt: now }
  const items = [...queue.items, next]
  return { items: items.length > QUEUE_MAX_ITEMS ? items.slice(items.length - QUEUE_MAX_ITEMS) : items }
}

export type SendOutcome = { ok: true } | { ok: false; retriable: boolean }

/**
 * Replays due events in order. Once an event is not sent yet (failed or not due), every
 * later event waits too, because later events may depend on earlier ones (for example a
 * submit before its confirmation). Non-retriable failures are dropped. An item that uses
 * up its attempts is dropped.
 */
export async function replayQueue<T>(
  queue: EventQueue<T>,
  now: number,
  send: (payload: T, idempotencyKey: string) => Promise<SendOutcome>,
): Promise<{ queue: EventQueue<T>; sent: string[]; dropped: string[] }> {
  const remaining: QueuedEvent<T>[] = []
  const sent: string[] = []
  const dropped: string[] = []
  let blocked = false

  for (const item of queue.items) {
    if (blocked || item.nextAttemptAt > now) {
      remaining.push(item)
      blocked = true
      continue
    }
    const outcome = await send(item.payload, item.idempotencyKey)
    if (outcome.ok) {
      sent.push(item.idempotencyKey)
      continue
    }
    if (!outcome.retriable) {
      dropped.push(item.idempotencyKey)
      continue
    }
    const attempts = item.attempts + 1
    if (attempts >= QUEUE_MAX_ATTEMPTS) {
      dropped.push(item.idempotencyKey)
      continue
    }
    remaining.push({ ...item, attempts, nextAttemptAt: now + backoffDelayMs(attempts) })
    blocked = true
  }

  return { queue: { items: remaining }, sent, dropped }
}
