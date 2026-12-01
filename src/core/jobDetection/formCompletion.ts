/**
 * Phase 6 — form field metadata and completion score (Module 7).
 *
 * Works on field metadata only (label, type, required, populated). Values are
 * never read or stored. Secret and demographic fields are dropped before any
 * payload is built, so they are not sent to the backend or to the AI model.
 */
import type { FieldMetadata, WizardStepInfo } from './types'

export type FieldSensitivity = 'allowed' | 'excluded_secret' | 'excluded_demographic'

/** Passwords, one-time codes, tokens, government and bank identifiers. */
const SECRET_FIELD_RE =
  /\b(password|passcode|pin\s*code|otp|one[-\s]?time|verification\s+code|security\s+code|csrf|authenticity\s+token|api\s*key|secret|token|ssn|social\s+security|national\s+id|passport|aadhaar|aadhar|pan\s+(?:card|number)|bank|iban|routing|account\s+number|credit\s+card|card\s+number|cvv)\b/i

/** Demographic and self-identification questions (not sent to AI, never auto-filled). */
const DEMOGRAPHIC_FIELD_RE =
  /\b(gender|sex|pronouns?|race|ethnicity|ethnic|religion|religious|sexual\s+orientation|disability|disabled|veteran|marital|date\s+of\s+birth|dob|nationality|caste)\b/i

export function classifyFieldSensitivity(field: Pick<FieldMetadata, 'label' | 'fieldType' | 'key'>): FieldSensitivity {
  const type = field.fieldType.toLowerCase()
  if (type === 'password' || type === 'hidden') return 'excluded_secret'
  const haystack = `${field.label} ${field.key} ${field.fieldType}`
  if (SECRET_FIELD_RE.test(haystack)) return 'excluded_secret'
  if (DEMOGRAPHIC_FIELD_RE.test(haystack)) return 'excluded_demographic'
  return 'allowed'
}

export interface FormCompletion {
  requiredCount: number
  requiredPopulated: number
  optionalCount: number
  optionalPopulated: number
  missingRequired: string[]
  excludedCount: number
  /** 0–100. Required fields carry 80% of the weight; optional fields carry 20%. */
  score: number
  allowedFields: FieldMetadata[]
}

const REQUIRED_WEIGHT = 0.8
const OPTIONAL_WEIGHT = 0.2

export function computeFormCompletion(fields: readonly FieldMetadata[]): FormCompletion {
  const allowedFields: FieldMetadata[] = []
  let excludedCount = 0
  for (const field of fields) {
    if (classifyFieldSensitivity(field) === 'allowed') allowedFields.push(field)
    else excludedCount += 1
  }

  const required = allowedFields.filter((f) => f.required)
  const optional = allowedFields.filter((f) => !f.required)
  const requiredPopulated = required.filter((f) => f.populated).length
  const optionalPopulated = optional.filter((f) => f.populated).length

  // Weights are normalized against the groups that actually exist on this form.
  const requiredRatio = required.length > 0 ? requiredPopulated / required.length : null
  const optionalRatio = optional.length > 0 ? optionalPopulated / optional.length : null
  let score = 0
  if (requiredRatio !== null && optionalRatio !== null) {
    score = REQUIRED_WEIGHT * requiredRatio + OPTIONAL_WEIGHT * optionalRatio
  } else if (requiredRatio !== null) {
    score = requiredRatio
  } else if (optionalRatio !== null) {
    score = optionalRatio
  }

  return {
    requiredCount: required.length,
    requiredPopulated,
    optionalCount: optional.length,
    optionalPopulated,
    missingRequired: required.filter((f) => !f.populated).map((f) => f.label.slice(0, 120)),
    excludedCount,
    score: Math.round(score * 100),
    allowedFields,
  }
}

/** Metadata-only shape sent to the backend. There is deliberately no value field. */
export interface FieldMetadataPayload {
  key: string
  category: FieldMetadata['category']
  fieldType: string
  label: string
  required: boolean
  populated: boolean
}

export function toFieldMetadataPayload(fields: readonly FieldMetadata[]): FieldMetadataPayload[] {
  return fields
    .filter((field) => classifyFieldSensitivity(field) === 'allowed')
    .map((field) => ({
      key: field.key.slice(0, 120),
      category: field.category,
      fieldType: field.fieldType.slice(0, 40),
      label: field.label.slice(0, 120),
      required: field.required,
      populated: field.populated,
    }))
}

const PAYLOAD_KEYS = new Set<string>(['key', 'category', 'fieldType', 'label', 'required', 'populated'])

/** Guard used by tests and the sender: rejects any payload entry with an extra (value-like) key. */
export function payloadHasOnlyMetadata(payload: readonly object[]): boolean {
  return payload.every((entry) => Object.keys(entry).every((key) => PAYLOAD_KEYS.has(key)))
}

/**
 * Multi-step forms (7.4): keeps the furthest step and the largest step count seen so the
 * progress survives SPA step changes. A new step never moves progress backwards.
 */
export function mergeWizardProgress(prev: WizardStepInfo | null, next: WizardStepInfo): WizardStepInfo {
  if (!prev) return next
  const currentStep = Math.max(prev.currentStep ?? 0, next.currentStep ?? 0) || null
  const totalSteps = Math.max(prev.totalSteps ?? 0, next.totalSteps ?? 0) || null
  return {
    isMultiStep: prev.isMultiStep || next.isMultiStep,
    currentStep,
    totalSteps,
    isReviewStep: next.isReviewStep,
    isFinalStep: next.isFinalStep,
  }
}
