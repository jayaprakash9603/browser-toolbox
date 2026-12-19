/**
 * Merges LetXPath locators into the Selector Studio candidate list.
 *
 * Existing generator candidates stay. LetXPath adds three things:
 * - new candidates for locators the generator did not produce (strategies letxpath-*);
 * - provenance and pick-time match counts on an existing candidate that LetXPath also produced, so the same
 *   expression is never listed twice;
 * - the default pick: the unique attribute locator that ranks first in the attribute priority list.
 *
 * Pure: no DOM and no chrome APIs. Safe in the side panel and in tests.
 */
import {
  DEFAULT_ATTRIBUTE_PRIORITY,
  type LetXPathBundle,
  type LetXPathCandidateMeta,
  type LetXPathFamily,
  type LetXPathLocator,
} from './letxpathTypes'
import { rankCandidates } from './score'
import type { RankMode, SelectorCandidate, SelectorKind, SelectorSnapshot, SelectorStrategy } from './types'

export interface LetXPathMergeOptions {
  /** Attribute names, highest priority first. Empty or missing falls back to DEFAULT_ATTRIBUTE_PRIORITY. */
  attributePriority?: readonly string[]
}

const STRATEGY_BY_FAMILY: Record<LetXPathFamily, SelectorStrategy> = {
  attribute: 'letxpath-priority',
  text: 'letxpath-text',
  label: 'letxpath-label',
  axes: 'letxpath-axes',
  // "Closest ID" locators are relative paths from an ancestor, so they count as axes.
  closest: 'letxpath-axes',
  table: 'letxpath-table',
  // A bare tag is the weakest locator. Structural scoring already penalises it.
  tag: 'structural',
}

function keyOf(kind: SelectorKind, expression: string): string {
  return `${kind}\u0000${expression}`
}

/** Bundle locators in upstream order, plus the table locator (reported apart from the attribute and text list). */
function entriesOf(bundle: LetXPathBundle): LetXPathLocator[] {
  const entries = [...bundle.locators]
  if (bundle.table?.tableLocator) {
    entries.push({
      kind: 'xpath',
      family: 'table',
      label: `Table XPath (${bundle.table.totalTables} on page)`,
      attribute: null,
      expression: bundle.table.tableLocator,
      matchCount: null,
      intendedMatched: null,
    })
  }
  return entries
}

function priorityRankOf(locator: LetXPathLocator, priority: readonly string[]): number {
  const index = locator.attribute == null ? -1 : priority.indexOf(locator.attribute)
  return index === -1 ? priority.length + 1 : index + 1
}

function reasonOf(locator: LetXPathLocator, rank: number): string {
  return locator.family === 'attribute' ? `LetXPath ${locator.label} (priority ${rank})` : `LetXPath ${locator.label}`
}

function contextOf(snapshot: SelectorSnapshot): SelectorCandidate['context'] {
  if (snapshot.shadowHosts.length) return 'requires-shadow'
  return snapshot.frame.isTop ? 'browser' : 'requires-frame'
}

function warningsOf(kind: SelectorKind, snapshot: SelectorSnapshot): string[] {
  if (!snapshot.shadowHosts.length) return []
  return kind === 'xpath'
    ? ['Ordinary XPath does not traverse shadow roots.']
    : ['Ordinary CSS does not pierce shadow roots unless you use a nested locator.']
}

/** Existing candidate that LetXPath also produced. Keeps its strategy and score inputs, adds the measurement. */
function annotate(
  item: SelectorCandidate,
  locator: LetXPathLocator,
  meta: LetXPathCandidateMeta,
  reason: string,
): SelectorCandidate {
  return {
    ...item,
    matchCount: item.matchCount ?? locator.matchCount,
    intendedMatched: item.intendedMatched ?? locator.intendedMatched,
    syntaxValid: item.syntaxValid ?? (locator.matchCount == null ? null : true),
    reasons: [...item.reasons, reason],
    letxpath: meta,
  }
}

/** New candidate for a locator the generator did not produce. uniqueness is derived later by applyScores. */
function build(
  locator: LetXPathLocator,
  meta: LetXPathCandidateMeta,
  reason: string,
  snapshot: SelectorSnapshot,
): SelectorCandidate {
  return {
    id: `letxpath:${locator.kind}:${locator.family}:${locator.expression}`,
    kind: locator.kind,
    strategy: STRATEGY_BY_FAMILY[locator.family],
    expression: locator.expression,
    context: contextOf(snapshot),
    uniqueness: 'unknown',
    matchCount: locator.matchCount,
    intendedMatched: locator.intendedMatched,
    syntaxValid: locator.matchCount == null ? null : true,
    score: 0,
    reasons: [reason],
    warnings: warningsOf(locator.kind, snapshot),
    letxpath: meta,
  }
}

/**
 * Returns the existing candidates (annotated where LetXPath agrees) followed by the new LetXPath candidates.
 * One row per kind and expression. Returns `existing` unchanged when the snapshot has no bundle.
 */
export function letxpathMerge(
  existing: SelectorCandidate[],
  snapshot: SelectorSnapshot,
  options: LetXPathMergeOptions = {},
): SelectorCandidate[] {
  const bundle = snapshot.letxpath
  if (!bundle) return existing
  const priority = options.attributePriority?.length ? options.attributePriority : DEFAULT_ATTRIBUTE_PRIORITY

  const merged = [...existing]
  const indexByKey = new Map<string, number>()
  merged.forEach((item, index) => {
    indexByKey.set(keyOf(item.kind, item.expression), index)
  })

  const added: SelectorCandidate[] = []
  const seen = new Set<string>()
  for (const locator of entriesOf(bundle)) {
    const key = keyOf(locator.kind, locator.expression)
    if (seen.has(key)) continue
    seen.add(key)
    const rank = priorityRankOf(locator, priority)
    const meta: LetXPathCandidateMeta = { family: locator.family, attribute: locator.attribute, priorityRank: rank }
    const reason = reasonOf(locator, rank)
    const index = indexByKey.get(key)
    if (index === undefined) {
      added.push(build(locator, meta, reason, snapshot))
    } else {
      merged[index] = annotate(merged[index], locator, meta, reason)
    }
  }
  return [...merged, ...added]
}

/**
 * True for the LetXPath default pick: a unique attribute locator that matches the picked element.
 * Utility copies (`evaluateAs` is set on them, never on originals) are excluded, so a derived `$()` or
 * `page.locator()` string can never become the default.
 */
export function isLetXPathPriorityPick(item: SelectorCandidate): boolean {
  return item.letxpath?.family === 'attribute'
    && item.uniqueness === 'unique'
    && item.intendedMatched === true
    && item.syntaxValid !== false
    && item.context !== 'requires-shadow'
    && item.evaluateAs == null
}

/** Lower is better: higher attribute priority, then CSS over XPath, then shorter, then lexical. */
function comparePicks(a: SelectorCandidate, b: SelectorCandidate): number {
  const rank = (a.letxpath?.priorityRank ?? 0) - (b.letxpath?.priorityRank ?? 0)
  if (rank) return rank
  if (a.kind !== b.kind) return a.kind === 'css' ? -1 : 1
  return a.expression.length - b.expression.length || a.expression.localeCompare(b.expression)
}

/** Moves the LetXPath default pick to index 0. Other candidates keep their order. */
export function pinLetXPathDefault(candidates: SelectorCandidate[]): SelectorCandidate[] {
  let pick: SelectorCandidate | null = null
  for (const item of candidates) {
    if (!isLetXPathPriorityPick(item)) continue
    if (!pick || comparePicks(item, pick) < 0) pick = item
  }
  if (!pick) return candidates
  const chosen = pick
  return [chosen, ...candidates.filter((item) => item !== chosen)]
}

/**
 * rankCandidates, then the default pin. Every re-rank in the studio goes through this, so that
 * in-page verification and rank-mode changes cannot drop the LetXPath default.
 */
export function rankWithLetXPathDefault(candidates: SelectorCandidate[], mode: RankMode): SelectorCandidate[] {
  return pinLetXPathDefault(rankCandidates(candidates, mode))
}
