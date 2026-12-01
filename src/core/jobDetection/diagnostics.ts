/**
 * Phase 10 — developer debug snapshot (Module 22) and user feedback records (Module 20).
 *
 * Privacy rules for this file:
 * - The debug snapshot holds counts, scores, durations and rule IDs. It never holds page text,
 *   titles, URLs' query strings, or descriptions.
 * - Feedback is stored as data. Nothing here changes rule files or weights. Rules change only
 *   through a reviewed code or config change.
 */
import type { PageDetectionResult } from './pageDetector'

const RULE_ID_RE = /^[a-z0-9_.-]{1,40}$/

export interface DebugSnapshotInput {
  detection: PageDetectionResult
  durationsMs: Record<string, number>
  aiFallbackUsed: boolean
  extractedFieldCount: number
}

export interface DebugSnapshot {
  rulesVersion: string
  pageType: string
  band: string
  popupAction: string
  scores: { portal: number; listing: number; detail: number }
  /** Only rule identifiers that match the safe-ID pattern. Free text is dropped. */
  positiveRuleIds: string[]
  negativeRuleIds: string[]
  durationsMs: Record<string, number>
  aiFallbackUsed: boolean
  extractedFieldCount: number
}

/** Keeps only identifiers. A signal that looks like a sentence (spaces, punctuation) is dropped. */
export function toRuleIds(signals: readonly string[]): string[] {
  return signals
    .map((s) => s.trim().toLowerCase().replace(/\s+/g, '_'))
    .filter((s) => RULE_ID_RE.test(s))
    .slice(0, 50)
}

export function buildDebugSnapshot(input: DebugSnapshotInput): DebugSnapshot {
  const { detection } = input
  const durations: Record<string, number> = {}
  for (const [key, value] of Object.entries(input.durationsMs)) {
    if (RULE_ID_RE.test(key) && Number.isFinite(value)) durations[key] = Math.max(0, Math.round(value))
  }
  return {
    rulesVersion: detection.rulesVersion,
    pageType: detection.pageType,
    band: detection.band,
    popupAction: detection.popupAction,
    scores: {
      portal: detection.scores.portal,
      listing: detection.scores.listing,
      detail: detection.scores.detail,
    },
    positiveRuleIds: toRuleIds(detection.positiveSignals),
    negativeRuleIds: toRuleIds(detection.negativeSignals),
    durationsMs: durations,
    aiFallbackUsed: input.aiFallbackUsed,
    extractedFieldCount: Math.max(0, Math.floor(input.extractedFieldCount)),
  }
}

export const FEEDBACK_KINDS = [
  'NOT_JOB_PAGE',
  'LISTING_PAGE',
  'INDIVIDUAL_JOB',
  'ALREADY_APPLIED',
  'NOT_SUBMITTED',
] as const
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]

export interface FeedbackRecord {
  kind: FeedbackKind
  /** Scheme, host and path only. Query strings are removed. */
  pageLocator: string
  pageType: string
  rulesVersion: string
  recordedAt: number
}

/** Makes a feedback record. It is data for later review. It does not change any rule. */
export function buildFeedbackRecord(
  kind: FeedbackKind,
  page: { url: string; pageType: string; rulesVersion: string },
  now: number,
): FeedbackRecord | null {
  if (!(FEEDBACK_KINDS as readonly string[]).includes(kind)) return null
  let locator: string
  try {
    const parsed = new URL(page.url)
    locator = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.slice(0, 300)
  } catch {
    return null
  }
  return {
    kind,
    pageLocator: locator,
    pageType: page.pageType.slice(0, 40),
    rulesVersion: page.rulesVersion.slice(0, 40),
    recordedAt: now,
  }
}
