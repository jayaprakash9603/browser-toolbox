import {
  atsCompleteEventSchema,
  atsKeywordEventSchema,
  isGroundedKeyword,
  type AtsOverlayEvent,
} from '@/core/ats-keywords/contract'
import { parseBackendProblem, parseSseStream } from '@/core/backend'
import { createLogger } from '@/core/logging'

import { backendFetch } from '../backend/runtime'

const logger = createLogger('ats-keywords')

export const ATS_KEYWORDS_PATH = '/api/v1/ja/ai/ats-keywords/stream'

export interface AtsStreamInput {
  text: string
  signal: AbortSignal
  emit: (event: AtsOverlayEvent) => void
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return undefined
  }
}

/**
 * Runs one authenticated ATS keyword request from the service worker (never from the page).
 * Every keyword is re-validated and re-grounded here before it reaches the overlay, so a
 * compromised or misbehaving backend cannot push unvalidated text into the page.
 * The caller supplies only the selection the user explicitly requested.
 */
export async function streamAtsKeywords(input: AtsStreamInput): Promise<void> {
  const { text, signal, emit } = input
  let response: Response
  try {
    response = await backendFetch(ATS_KEYWORDS_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ text, consent: true }),
      signal,
    })
  } catch (error) {
    if (signal.aborted) return
    logger.warn('ats keyword request failed', error)
    emit({ kind: 'error', message: 'Could not reach the backend. Check the connection and retry.' })
    return
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    const problem = parseBackendProblem(body)
    emit({
      kind: 'error',
      message: problem.detail || `Request failed (${response.status}). Retry later.`,
    })
    return
  }

  if (!response.body) {
    emit({ kind: 'error', message: 'The backend returned an empty response.' })
    return
  }

  let completed = false
  const seen = new Set<string>()
  let seq = 0
  emit({ kind: 'status', phase: 'connecting' })
  try {
    for await (const frame of parseSseStream(response.body)) {
      if (signal.aborted) return
      if (frame.event === 'status') {
        emit({ kind: 'status', phase: 'validated' })
      } else if (frame.event === 'keyword') {
        const parsed = atsKeywordEventSchema.safeParse(parseJson(frame.data))
        if (!parsed.success) continue
        const item = parsed.data
        if (!isGroundedKeyword(item.text, text)) continue
        const key = item.text.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        seq += 1
        emit({
          kind: 'keyword',
          seq,
          text: item.text,
          category: item.category,
          excerpt: item.excerpt,
        })
      } else if (frame.event === 'complete') {
        const parsed = atsCompleteEventSchema.safeParse(parseJson(frame.data))
        completed = true
        emit({ kind: 'complete', count: parsed.success ? parsed.data.count : seen.size })
      } else if (frame.event === 'error') {
        const data = parseJson(frame.data) as { message?: unknown } | undefined
        const message = typeof data?.message === 'string' ? data.message : 'Generation failed.'
        emit({ kind: 'error', message: message.slice(0, 300) })
        return
      }
    }
  } catch (error) {
    if (signal.aborted) return
    logger.warn('ats keyword stream interrupted', error)
    emit({ kind: 'error', message: 'The connection was interrupted. Retry to try again.' })
    return
  }

  if (signal.aborted) return
  if (!completed) {
    emit({ kind: 'error', message: 'The results were incomplete. Retry to try again.' })
  }
}
