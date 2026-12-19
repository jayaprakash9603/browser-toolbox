import type { SelectorCandidate } from './types'
import { resolveLocatorQuery } from './utility'

export const DISPLAY_CANDIDATE_LIMIT = 8
const MAX_PER_STRATEGY = 2
const COMFORTABLE_STEP_COUNT = 4
const POSITIONAL_PATTERN = /\[\s*\d+\s*\]|position\(\)|last\(\)/
const ABSOLUTE_PATTERN = /^\/(html|body)\b/

function stepCount(expression: string): number {
  return expression.split('/').filter((part) => part.length > 0).length
}

export function displayPriority(candidate: SelectorCandidate): number {
  let priority = candidate.score
  if (candidate.syntaxValid === false) priority -= 200
  if (candidate.matchCount === 1 && candidate.intendedMatched !== false) priority += 40
  if (candidate.matchCount === 0) priority -= 80
  if (candidate.intendedMatched === false) priority -= 60
  if (POSITIONAL_PATTERN.test(candidate.expression)) priority -= 25
  if (ABSOLUTE_PATTERN.test(candidate.expression)) priority -= 30
  priority -= Math.max(0, stepCount(candidate.expression) - COMFORTABLE_STEP_COUNT) * 4
  return priority
}

export function underlyingLocatorKey(candidate: SelectorCandidate): string {
  const query = resolveLocatorQuery(candidate)
  return `${query.kind}:${query.expression}`
}

export function pickDisplayCandidates(
  candidates: SelectorCandidate[],
  limit = DISPLAY_CANDIDATE_LIMIT,
): SelectorCandidate[] {
  const valid = candidates.filter((item) => item.syntaxValid !== false)
  const pool = valid.length ? valid : candidates
  const ranked = [...pool].sort((a, b) => displayPriority(b) - displayPriority(a))
  const seenLocators = new Set<string>()
  const perStrategy = new Map<string, number>()
  const chosen: SelectorCandidate[] = []
  for (const item of ranked) {
    if (chosen.length >= limit) break
    const locatorKey = underlyingLocatorKey(item)
    if (seenLocators.has(locatorKey) || seenLocators.has(`expr:${item.expression}`)) continue
    const used = perStrategy.get(item.strategy) ?? 0
    if (used >= MAX_PER_STRATEGY) continue
    seenLocators.add(locatorKey)
    seenLocators.add(`expr:${item.expression}`)
    perStrategy.set(item.strategy, used + 1)
    chosen.push(item)
  }
  return chosen
}
