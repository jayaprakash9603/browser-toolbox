/**
 * Explainable, per-dimension confidence scoring.
 * Independent evidence groups cannot be counted twice. Keyword-only
 * matches never reach 100 — that score is reserved for verified states.
 */
import { nextExpectedStage } from './chainStages'
import type { DetectionChainStage } from './types'

export type ConfidenceDimension =
  | 'job_listing'
  | 'job_details'
  | 'application_form'
  | 'form_filling'
  | 'review_page'
  | 'submission_confirmation'
  | 'email_confirmation'

export type DetectionDecision = 'confirmed' | 'probable' | 'weak' | 'rejected'

export interface EvidenceItem {
  id: string
  group: string
  label: string
  points: number
}

export interface DimensionScore {
  dimension: ConfidenceDimension
  confidence: number
  evidence: string[]
  negativeEvidence: string[]
  matchedPatterns: string[]
  missingEvidence: string[]
  decision: DetectionDecision
}

export interface ExplainableDetectionResult {
  pageType: string
  confidence: number
  evidence: string[]
  negativeEvidence: string[]
  matchedPatterns: string[]
  missingEvidence: string[]
  previousStage: DetectionChainStage | ''
  nextExpectedStage: DetectionChainStage | ''
  jobSessionId: string
  decision: DetectionDecision
  pageClassificationConfidence: number
  jobIdentityConfidence: number
  applicationCompletionConfidence: number
  dimensions: Record<ConfidenceDimension, DimensionScore>
}

export const DEFAULT_DIMENSION_WEIGHTS: Record<ConfidenceDimension, Record<string, number>> = {
  job_listing: {
    careers_or_ats_url: 20,
    repeated_job_cards: 25,
    job_titles: 15,
    job_links: 15,
    location_or_department: 10,
    listing_heading_or_filters: 10,
    apply_or_view_actions: 5,
  },
  job_details: {
    job_identifier: 15,
    valid_title: 20,
    job_description: 20,
    company: 10,
    location: 10,
    responsibilities_or_requirements: 10,
    apply_action: 5,
    employment_or_experience: 5,
    ats_or_schema: 5,
  },
  application_form: {
    previous_job_session: 15,
    apply_action_recorded: 15,
    same_job_context: 10,
    application_url_or_ats: 10,
    candidate_identity_fields: 10,
    resume_upload_field: 10,
    education_or_experience_fields: 10,
    job_specific_questions: 10,
    application_dom: 5,
    continue_or_save_action: 5,
  },
  form_filling: {
    identity_populated: 25,
    resume_uploaded: 25,
    required_fields_progress: 20,
    experience_or_education_populated: 15,
    questions_answered: 15,
  },
  review_page: {
    previous_form_chain: 20,
    review_heading: 15,
    candidate_summary: 15,
    resume_summary: 10,
    questions_summary: 10,
    edit_actions: 10,
    final_submit_action: 10,
    review_route_or_step: 10,
  },
  submission_confirmation: {
    active_session: 20,
    confirmation_phrase: 25,
    job_title_match: 15,
    company_match: 15,
    reference_id: 15,
    success_route: 10,
  },
  email_confirmation: {
    company_match: 20,
    job_title_match: 20,
    candidate_account: 15,
    application_id: 20,
    requisition_id: 10,
    time_window: 5,
    confirmation_wording: 10,
  },
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(value)))
}

function decisionFor(score: number): DetectionDecision {
  if (score >= 85) return 'confirmed'
  if (score >= 50) return 'probable'
  if (score >= 30) return 'weak'
  return 'rejected'
}

export function scoreDimension(input: {
  dimension: ConfidenceDimension
  hits: EvidenceItem[]
  negatives?: string[]
  missing?: string[]
  patterns?: string[]
  verifiedTerminal?: boolean
  weights?: Record<string, number>
}): DimensionScore {
  const weights = input.weights ?? DEFAULT_DIMENSION_WEIGHTS[input.dimension]
  const seenGroups = new Set<string>()
  const evidence: string[] = []
  let raw = 0
  for (const hit of input.hits) {
    if (seenGroups.has(hit.group)) continue
    seenGroups.add(hit.group)
    const allowed = weights[hit.group] ?? hit.points
    const pts = Math.min(hit.points, allowed)
    raw += pts
    evidence.push(hit.label)
  }
  const weightTotal = Object.values(weights).reduce((sum, value) => sum + Math.max(0, value), 0) || 100
  let confidence = clamp((raw / weightTotal) * 100)
  if (!input.verifiedTerminal) confidence = Math.min(confidence, 99)
  if (input.verifiedTerminal && confidence >= 85) confidence = 100
  return {
    dimension: input.dimension,
    confidence,
    evidence,
    negativeEvidence: input.negatives ?? [],
    matchedPatterns: input.patterns ?? [],
    missingEvidence: input.missing ?? [],
    decision: decisionFor(confidence),
  }
}

export function emptyDimension(dimension: ConfidenceDimension): DimensionScore {
  return {
    dimension,
    confidence: 0,
    evidence: [],
    negativeEvidence: [],
    matchedPatterns: [],
    missingEvidence: Object.keys(DEFAULT_DIMENSION_WEIGHTS[dimension]),
    decision: 'rejected',
  }
}

export function composeExplainableResult(input: {
  pageType: string
  jobSessionId: string
  previousStage?: DetectionChainStage | ''
  dimensions: Partial<Record<ConfidenceDimension, DimensionScore>>
  primary: ConfidenceDimension
}): ExplainableDetectionResult {
  const all: Record<ConfidenceDimension, DimensionScore> = {
    job_listing: input.dimensions.job_listing ?? emptyDimension('job_listing'),
    job_details: input.dimensions.job_details ?? emptyDimension('job_details'),
    application_form: input.dimensions.application_form ?? emptyDimension('application_form'),
    form_filling: input.dimensions.form_filling ?? emptyDimension('form_filling'),
    review_page: input.dimensions.review_page ?? emptyDimension('review_page'),
    submission_confirmation: input.dimensions.submission_confirmation ?? emptyDimension('submission_confirmation'),
    email_confirmation: input.dimensions.email_confirmation ?? emptyDimension('email_confirmation'),
  }
  const primary = all[input.primary]
  const previous = input.previousStage ?? ''
  const next = previous ? nextExpectedStage(previous as DetectionChainStage) ?? '' : ''
  return {
    pageType: input.pageType,
    confidence: primary.confidence,
    evidence: primary.evidence,
    negativeEvidence: primary.negativeEvidence,
    matchedPatterns: primary.matchedPatterns,
    missingEvidence: primary.missingEvidence,
    previousStage: previous,
    nextExpectedStage: next,
    jobSessionId: input.jobSessionId,
    decision: primary.decision,
    pageClassificationConfidence: primary.confidence,
    jobIdentityConfidence: all.job_details.confidence,
    applicationCompletionConfidence: Math.max(all.form_filling.confidence, all.review_page.confidence),
    dimensions: all,
  }
}

export function listingHits(flags: {
  careersOrAtsUrl?: boolean
  repeatedJobCards?: boolean
  jobTitles?: boolean
  jobLinks?: boolean
  locationOrDepartment?: boolean
  listingHeadingOrFilters?: boolean
  applyOrViewActions?: boolean
  cardCount?: number
}): EvidenceItem[] {
  const hits: EvidenceItem[] = []
  if (flags.careersOrAtsUrl) hits.push({ id: 'url', group: 'careers_or_ats_url', label: 'Careers or ATS URL', points: 20 })
  if (flags.repeatedJobCards && (flags.cardCount ?? 0) >= 2) {
    hits.push({ id: 'cards', group: 'repeated_job_cards', label: 'Repeated job cards', points: 25 })
  }
  if (flags.jobTitles) hits.push({ id: 'titles', group: 'job_titles', label: 'Job titles detected', points: 15 })
  if (flags.jobLinks) hits.push({ id: 'links', group: 'job_links', label: 'Job-specific links', points: 15 })
  if (flags.locationOrDepartment) {
    hits.push({ id: 'loc', group: 'location_or_department', label: 'Location or department labels', points: 10 })
  }
  if (flags.listingHeadingOrFilters) {
    hits.push({ id: 'filters', group: 'listing_heading_or_filters', label: 'Listing heading or search controls', points: 10 })
  }
  if (flags.applyOrViewActions) {
    hits.push({ id: 'cta', group: 'apply_or_view_actions', label: 'Apply or View Job actions', points: 5 })
  }
  return hits
}

export function jobDetailHits(flags: {
  jobIdentifier?: boolean
  validTitle?: boolean
  jobDescription?: boolean
  company?: boolean
  location?: boolean
  responsibilitiesOrRequirements?: boolean
  applyAction?: boolean
  employmentOrExperience?: boolean
  atsOrSchema?: boolean
}): EvidenceItem[] {
  const hits: EvidenceItem[] = []
  if (flags.jobIdentifier) hits.push({ id: 'id', group: 'job_identifier', label: 'Job-specific URL or identifier', points: 15 })
  if (flags.validTitle) hits.push({ id: 'title', group: 'valid_title', label: 'Valid job title', points: 20 })
  if (flags.jobDescription) hits.push({ id: 'desc', group: 'job_description', label: 'Job description', points: 20 })
  if (flags.company) hits.push({ id: 'co', group: 'company', label: 'Company identity', points: 10 })
  if (flags.location) hits.push({ id: 'loc', group: 'location', label: 'Job location', points: 10 })
  if (flags.responsibilitiesOrRequirements) {
    hits.push({ id: 'req', group: 'responsibilities_or_requirements', label: 'Responsibilities or requirements', points: 10 })
  }
  if (flags.applyAction) hits.push({ id: 'apply', group: 'apply_action', label: 'Apply action', points: 5 })
  if (flags.employmentOrExperience) {
    hits.push({ id: 'emp', group: 'employment_or_experience', label: 'Employment or experience', points: 5 })
  }
  if (flags.atsOrSchema) hits.push({ id: 'schema', group: 'ats_or_schema', label: 'ATS or JobPosting schema', points: 5 })
  return hits
}
