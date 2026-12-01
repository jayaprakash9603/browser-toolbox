/**
 * The only path from a browser event to the backend (Phase 1 and 2).
 *
 * An allowlist: any key not named here is dropped, so a value the candidate typed can
 * never leave the browser by accident. Field inventories keep definitions only and are sent
 * only when the field-inventory flag is on.
 */
import { FEATURE_FLAGS } from './featureFlags'
import { PAGE_DETECTION_RULES_VERSION } from './pageRules'
import { toFieldMetadataPayload, type FieldMetadataPayload } from './formCompletion'
import type { FieldMetadata } from './types'

export const OUTBOUND_SCHEMA_VERSION = 1
const MAX_TEXT = 500
const MAX_DESCRIPTION = 12000
const MAX_MATCHED_PHRASES = 10
const SESSION_SEQ_LIMIT = 200

const TOP_LEVEL_KEYS = [
  'idempotencyKey',
  'sessionId',
  'eventType',
  'state',
  'classification',
  'timestamp',
  'job',
  'identifiers',
  'formSummary',
  'submission',
  'confidence',
  'fieldMetadata',
  'stageIndex',
] as const

const JOB_TEXT_KEYS = [
  'jobTitle',
  'companyName',
  'portalName',
  'jobLocation',
  'jobId',
  'requisitionId',
  'companyDomain',
  'employmentType',
  'experienceRequired',
  'workMode',
  'salaryRange',
] as const

const URL_KEYS = ['originalJobUrl', 'canonicalUrl', 'applicationUrl'] as const

const CONFIDENCE_KEYS = [
  'overallScore',
  'submissionConfidence',
  'portalConfidence',
  'jobIdentityConfidence',
  'intentConfidence',
] as const

const FORM_COUNT_KEYS = [
  'totalFields',
  'populatedFields',
  'requiredFields',
  'requiredPopulated',
  'applicationQuestionsCompleted',
  'stepsVisited',
] as const

const seqBySession = new Map<string, number>()

/** Per-session sequence number, so the backend can ignore out-of-order events. */
export function nextSequence(sessionId: string): number {
  const current = seqBySession.get(sessionId)
  const next = (current ?? -1) + 1
  if (current === undefined && seqBySession.size >= SESSION_SEQ_LIMIT) {
    const oldest = seqBySession.keys().next().value
    if (oldest !== undefined) seqBySession.delete(oldest)
  }
  seqBySession.set(sessionId, next)
  return next
}

/** Keeps a URL but drops its query string and fragment, which can carry tokens. */
export function stripUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) return undefined
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined
    parsed.search = ''
    parsed.hash = ''
    return parsed.toString().slice(0, MAX_TEXT)
  } catch {
    return undefined
  }
}

function text(value: unknown, max = MAX_TEXT): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim().slice(0, max) : undefined
}

function pickJob(job: unknown): Record<string, unknown> {
  if (!job || typeof job !== 'object') return {}
  const source = job as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of JOB_TEXT_KEYS) {
    const value = text(source[key])
    if (value !== undefined) out[key] = value
  }
  for (const key of URL_KEYS) {
    const value = stripUrl(source[key])
    if (value !== undefined) out[key] = value
  }
  const description = text(source.jobDescription, MAX_DESCRIPTION)
  if (description !== undefined) out.jobDescription = description
  return out
}

function pickNumbers(source: unknown, keys: readonly string[]): Record<string, number> | undefined {
  if (!source || typeof source !== 'object') return undefined
  const out: Record<string, number> = {}
  for (const key of keys) {
    const value = (source as Record<string, unknown>)[key]
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = Math.round(value)
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function pickSubmission(source: unknown): Record<string, unknown> | undefined {
  if (!source || typeof source !== 'object') return undefined
  const record = source as Record<string, unknown>
  const out: Record<string, unknown> = {}
  const buttonText = text(record.buttonText, 120)
  if (buttonText !== undefined) out.buttonText = buttonText
  const surface = text(record.confirmationSurface, 40)
  if (surface !== undefined) out.confirmationSurface = surface
  const failure = text(record.failureReason, 200)
  if (failure !== undefined) out.failureReason = failure
  if (Array.isArray(record.matchedPhrases)) {
    out.matchedPhrases = record.matchedPhrases
      .filter((p): p is string => typeof p === 'string')
      .slice(0, MAX_MATCHED_PHRASES)
      .map((p) => p.slice(0, 120))
  }
  return out
}

function pickIdentifiers(source: unknown): Record<string, string> | undefined {
  if (!source || typeof source !== 'object') return undefined
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
    const clean = text(value, 120)
    if (clean !== undefined && key.length <= 40) out[key] = clean
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/** Field definitions only. Empty when the field-inventory flag is off. */
function pickFieldInventory(fields: unknown): FieldMetadataPayload[] | undefined {
  if (!FEATURE_FLAGS.fieldInventory || !Array.isArray(fields)) return undefined
  const typed = (fields as FieldMetadata[]).filter((f) => f && typeof f === 'object' && typeof f.key === 'string')
  const payload = toFieldMetadataPayload(typed)
  return payload.length > 0 ? payload.slice(0, 400) : undefined
}

export type OutboundEvent = Record<string, unknown>

/** Builds the body sent to the backend. The envelope adds schema, rule version and sequence. */
export function buildOutboundEvent(event: Record<string, unknown>): OutboundEvent {
  const out: OutboundEvent = {}
  for (const key of TOP_LEVEL_KEYS) {
    if (!(key in event)) continue
    switch (key) {
      case 'idempotencyKey':
      case 'sessionId':
      case 'eventType':
      case 'state':
      case 'classification':
      case 'timestamp': {
        const value = text(event[key], 160)
        if (value !== undefined) out[key] = value
        break
      }
      case 'job':
        out.job = pickJob(event.job)
        break
      case 'identifiers': {
        const identifiers = pickIdentifiers(event.identifiers)
        if (identifiers) out.identifiers = identifiers
        break
      }
      case 'formSummary': {
        const counts = pickNumbers(event.formSummary, FORM_COUNT_KEYS)
        if (counts) out.formSummary = counts
        break
      }
      case 'submission': {
        const submission = pickSubmission(event.submission)
        if (submission) out.submission = submission
        break
      }
      case 'confidence': {
        const confidence = pickNumbers(event.confidence, CONFIDENCE_KEYS)
        if (confidence) {
          // Scores are integers from 0 to 100.
          for (const key of Object.keys(confidence)) {
            confidence[key] = Math.max(0, Math.min(100, confidence[key]))
          }
          out.confidence = confidence
        }
        break
      }
      case 'fieldMetadata': {
        const fields = pickFieldInventory(event.fieldMetadata)
        if (fields) out.fieldMetadata = fields
        break
      }
      case 'stageIndex': {
        const stage = event.stageIndex
        if (typeof stage === 'number' && Number.isInteger(stage) && stage >= 0 && stage <= 99) out.stageIndex = stage
        break
      }
    }
  }

  const sessionId = typeof out.sessionId === 'string' ? out.sessionId : 'unknown'
  out.eventId = out.idempotencyKey ?? `${sessionId}:${Date.now()}`
  out.seq = nextSequence(sessionId)
  out.schemaVersion = OUTBOUND_SCHEMA_VERSION
  out.ruleSetVersion = PAGE_DETECTION_RULES_VERSION
  return out
}

/** Test helper: the top-level keys the backend allows (kept in sync with BrowserEventIn). */
export const ALLOWED_OUTBOUND_KEYS: readonly string[] = [
  ...TOP_LEVEL_KEYS,
  'eventId',
  'seq',
  'schemaVersion',
  'ruleSetVersion',
]
