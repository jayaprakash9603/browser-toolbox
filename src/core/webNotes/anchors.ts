import { WEB_NOTES_CONFIDENCE_HIGH, WEB_NOTES_CONFIDENCE_MEDIUM } from './constants'
import { normalizeForMatch, normalizeQuote, surroundingContext } from './text'
import type { TextQuoteMatch, WebNoteAnchor } from './types'

export function createTextAnchor(
  source: string,
  start: number,
  end: number,
  extra?: Partial<WebNoteAnchor>,
): WebNoteAnchor {
  const exact = source.slice(start, end)
  const { prefix, suffix } = surroundingContext(source, start, end)
  return {
    type: 'text',
    exactText: exact,
    prefix,
    suffix,
    startOffset: start,
    endOffset: end,
    confidence: 1,
    ...extra,
  }
}

function findAll(haystack: string, needle: string): number[] {
  if (!needle) return []
  const hits: number[] = []
  let from = 0
  while (from <= haystack.length - needle.length) {
    const index = haystack.indexOf(needle, from)
    if (index < 0) break
    hits.push(index)
    from = index + Math.max(1, needle.length)
  }
  return hits
}

function scoreHit(source: string, start: number, end: number, anchor: Pick<WebNoteAnchor, 'prefix' | 'suffix' | 'startOffset'>, base: number): number {
  let score = base
  if (anchor.prefix) {
    const actual = source.slice(Math.max(0, start - anchor.prefix.length), start)
    if (actual === anchor.prefix) score += 0.08
    else if (normalizeForMatch(actual) === normalizeForMatch(anchor.prefix)) score += 0.04
    else score -= 0.12
  }
  if (anchor.suffix) {
    const actual = source.slice(end, end + (anchor.suffix.length ?? 0))
    if (actual === anchor.suffix) score += 0.08
    else if (normalizeForMatch(actual) === normalizeForMatch(anchor.suffix)) score += 0.04
    else score -= 0.12
  }
  if (anchor.startOffset != null && Math.abs(anchor.startOffset - start) <= 8) score += 0.02
  return Math.max(0, Math.min(1, score))
}

export function resolveTextQuote(source: string, anchor: Pick<WebNoteAnchor, 'exactText' | 'prefix' | 'suffix' | 'startOffset' | 'endOffset'>): TextQuoteMatch | null {
  const exact = normalizeQuote(anchor.exactText ?? '')
  if (!exact) return null

  const exactHits = findAll(source, exact)
  if (exactHits.length > 0) {
    const ranked = exactHits
      .map((start) => {
        const end = start + exact.length
        return { start, end, confidence: scoreHit(source, start, end, anchor, 0.96), ambiguous: exactHits.length > 1 }
      })
      .sort((a, b) => b.confidence - a.confidence)
    const best = ranked[0]
    if (best.ambiguous && best.confidence < WEB_NOTES_CONFIDENCE_MEDIUM) {
      return { ...best, confidence: Math.min(best.confidence, 0.65) }
    }
    return best
  }

  const normalizedSource = normalizeForMatch(source)
  const normalizedNeedle = normalizeForMatch(exact)
  const normalizedHits = findAll(normalizedSource, normalizedNeedle)
  if (normalizedHits.length === 0) return null

  const mapped = normalizedHits.map((normStart) => {
    const ratio = source.length / Math.max(1, normalizedSource.length)
    const start = Math.max(0, Math.min(source.length - exact.length, Math.round(normStart * ratio)))
    const end = Math.min(source.length, start + exact.length)
    return {
      start,
      end,
      confidence: scoreHit(source, start, end, anchor, 0.78),
      ambiguous: normalizedHits.length > 1,
    }
  })
  mapped.sort((a, b) => b.confidence - a.confidence)
  return mapped[0] ?? null
}

export function confidenceBand(confidence: number): 'high' | 'medium' | 'low' {
  if (confidence >= WEB_NOTES_CONFIDENCE_HIGH) return 'high'
  if (confidence >= WEB_NOTES_CONFIDENCE_MEDIUM) return 'medium'
  return 'low'
}

export function needsReattach(confidence: number | undefined, found: boolean): boolean {
  if (!found) return true
  return (confidence ?? 0) < WEB_NOTES_CONFIDENCE_MEDIUM
}
