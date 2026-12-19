import { generateCssCandidates } from './css'
import { letxpathMerge, rankWithLetXPathDefault } from './letxpathMerge'
import { applyScores } from './score'
import type { RankMode, SelectorCandidate, SelectorSnapshot } from './types'
import { utilityCandidatesFrom } from './utility'
import { generateXPathCandidates } from './xpath'

const AXIS_STRATEGIES = new Set<SelectorCandidate['strategy']>([
  'relative',
  'ancestor',
  'parent-child',
  'sibling',
  'structural',
  'letxpath-axes',
])

export interface GenerateOptions {
  includeAxes?: boolean
  /** Attribute priority for LetXPath locators. Defaults to DEFAULT_ATTRIBUTE_PRIORITY. */
  attributePriority?: readonly string[]
}

export function generateCandidates(
  snapshot: SelectorSnapshot,
  mode: RankMode = 'stable',
  options?: GenerateOptions,
): SelectorCandidate[] {
  let raw = letxpathMerge(
    [...generateCssCandidates(snapshot), ...generateXPathCandidates(snapshot)],
    snapshot,
    { attributePriority: options?.attributePriority },
  )
  if (options?.includeAxes === false) {
    raw = raw.filter((item) => !AXIS_STRATEGIES.has(item.strategy))
  }
  const ranked = rankWithLetXPathDefault(applyScores(raw, snapshot), mode)
  return [...ranked, ...utilityCandidatesFrom(ranked, snapshot)]
}

export function bestCandidate(candidates: SelectorCandidate[]): SelectorCandidate | null {
  const usable = candidates.filter(
    (item) => item.syntaxValid !== false && item.uniqueness !== 'none' && item.context !== 'cannot-verify',
  )
  return usable[0] ?? candidates[0] ?? null
}

export function candidatesByKind(
  candidates: SelectorCandidate[],
  kind: 'css' | 'xpath',
): SelectorCandidate[] {
  return candidates.filter((item) => item.kind === kind)
}
