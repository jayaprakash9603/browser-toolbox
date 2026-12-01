/**
 * AI extraction fallback (Module 13.3 / Phase 3). Pure logic only; the network call
 * lives in the background worker. Rules:
 *  - Runs only when deterministic extraction misses a title or description.
 *  - Sends a bounded, scrubbed excerpt with forms, navigation and chrome removed.
 *  - Accepts an AI value only if it appears verbatim in that excerpt (no invented titles).
 *  - Never overwrites a deterministic value; only fills empty fields.
 */

import { boundedText } from './domAnalyzer'
import type { ExtractedJobData, JobDetailFields } from './types'

export const AI_MIN_DESCRIPTION_LENGTH = 160
/** Backend task input limit is 8000 characters; keep headroom. */
export const AI_EXCERPT_MAX_CHARS = 6000

export function extractionNeedsAi(job: ExtractedJobData): boolean {
  return !job.jobTitle || !job.jobDescription || job.jobDescription.length < AI_MIN_DESCRIPTION_LENGTH
}

const SCRUB_RULES: ReadonlyArray<[RegExp, string]> = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]'],
  [/\+?\d[\d\s().-]{7,}\d/g, '[redacted-number]'],
  [/\b(?:Bearer\s+[A-Za-z0-9._-]{16,}|eyJ[A-Za-z0-9._-]{16,})\b/g, '[redacted-token]'],
]

/** Removes contact details and token-like strings from text sent to the model. */
export function scrubForAi(text: string): string {
  return SCRUB_RULES.reduce((acc, [re, replacement]) => acc.replace(re, replacement), text)
}

const EXCLUDED_FOR_AI = 'form, input, select, textarea, button, script, style, noscript, template, nav, header, footer, aside, [role="dialog"], [role="navigation"], [aria-hidden="true"]'

/** Bounded, scrubbed visible text of the job content region. Form values are never included. */
export function buildAiExtractionText(doc: Document, maxChars = AI_EXCERPT_MAX_CHARS): string {
  const region = doc.querySelector('main, article, [role="main"]') ?? doc.body
  if (!region) return ''
  const clone = region.cloneNode(true) as Element
  for (const el of Array.from(clone.querySelectorAll(EXCLUDED_FOR_AI))) el.remove()
  return scrubForAi(boundedText(clone, maxChars)).slice(0, maxChars)
}

export interface AiExtractionCandidate {
  title: string | null
  company: string | null
  skills: string[]
}

const EMPTY_CANDIDATE: AiExtractionCandidate = { title: null, company: null, skills: [] }

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase()
}

function groundedString(value: unknown, min: number, max: number, source: string): string | null {
  if (typeof value !== 'string') return null
  const text = value.replace(/\s+/g, ' ').trim()
  if (text.length < min || text.length > max) return null
  // Grounding: the model may only repeat text the page actually contains.
  return normalize(source).includes(normalize(text)) ? text : null
}

/**
 * Validates raw model output (already parsed JSON). Any field that is not a string of
 * the right size, or does not occur in the source excerpt, is dropped.
 */
export function groundAiExtraction(raw: unknown, sourceText: string): AiExtractionCandidate {
  if (!raw || typeof raw !== 'object') return EMPTY_CANDIDATE
  const obj = raw as Record<string, unknown>
  const skills = Array.isArray(obj.skills)
    ? obj.skills
        .map((s) => groundedString(s, 2, 60, sourceText))
        .filter((s): s is string => s !== null)
        .slice(0, 20)
    : []
  return {
    title: groundedString(obj.title, 3, 180, sourceText),
    company: groundedString(obj.company, 2, 120, sourceText),
    skills,
  }
}

/** Fills empty fields only. Deterministic values are never replaced. */
export function mergeAiExtraction(job: ExtractedJobData, ai: AiExtractionCandidate): ExtractedJobData {
  const assisted: JobDetailFields['aiAssistedFields'] = []
  const next: ExtractedJobData = { ...job }
  if (!job.jobTitle && ai.title) {
    next.jobTitle = ai.title
    assisted.push('jobTitle')
  }
  if (!job.companyName && ai.company) {
    next.companyName = ai.company
    assisted.push('companyName')
  }
  if (job.details) {
    const skillsEmpty = job.details.requiredSkills.length === 0
    const details: JobDetailFields = {
      ...job.details,
      requiredSkills: skillsEmpty && ai.skills.length > 0 ? ai.skills : job.details.requiredSkills,
    }
    if (skillsEmpty && ai.skills.length > 0) assisted.push('requiredSkills')
    details.aiAssistedFields = [...job.details.aiAssistedFields, ...assisted]
    next.details = details
  }
  return next
}
