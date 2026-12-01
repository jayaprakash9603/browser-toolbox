import { describe, expect, it } from 'vitest'

import {
  classifyFieldSensitivity,
  computeFormCompletion,
  mergeWizardProgress,
  payloadHasOnlyMetadata,
  toFieldMetadataPayload,
  type FieldMetadata,
  type WizardStepInfo,
} from '@/core/jobDetection'

function field(label: string, extra: Partial<FieldMetadata> = {}): FieldMetadata {
  return {
    key: label.toLowerCase().replace(/\s+/g, '_'),
    category: 'personal',
    fieldType: 'text',
    label,
    required: false,
    populated: false,
    ...extra,
  }
}

describe('field sensitivity (Module 7)', () => {
  it('excludes passwords, OTPs, tokens and government or bank identifiers', () => {
    expect(classifyFieldSensitivity(field('Password', { fieldType: 'password' }))).toBe('excluded_secret')
    expect(classifyFieldSensitivity(field('Enter the one-time code'))).toBe('excluded_secret')
    expect(classifyFieldSensitivity(field('CSRF token', { key: 'csrf_token', fieldType: 'hidden' }))).toBe('excluded_secret')
    expect(classifyFieldSensitivity(field('Social Security Number'))).toBe('excluded_secret')
    expect(classifyFieldSensitivity(field('Bank account number'))).toBe('excluded_secret')
  })

  it('excludes demographic answers', () => {
    expect(classifyFieldSensitivity(field('Gender'))).toBe('excluded_demographic')
    expect(classifyFieldSensitivity(field('Are you a veteran?'))).toBe('excluded_demographic')
    expect(classifyFieldSensitivity(field('Ethnicity'))).toBe('excluded_demographic')
  })

  it('keeps ordinary job-application fields', () => {
    expect(classifyFieldSensitivity(field('Email address'))).toBe('allowed')
    expect(classifyFieldSensitivity(field('Years of experience'))).toBe('allowed')
  })
})

describe('completion score (Module 7.3)', () => {
  it('weights required fields at 80% and optional at 20% when both exist', () => {
    const result = computeFormCompletion([
      field('First name', { required: true, populated: true }),
      field('Last name', { required: true, populated: false }),
      field('Phone', { required: false, populated: true }),
      field('Address', { required: false, populated: false }),
    ])
    // required 1/2 = 0.5 -> 0.4 ; optional 1/2 = 0.5 -> 0.1 ; total 50
    expect(result.score).toBe(50)
    expect(result.missingRequired).toEqual(['Last name'])
  })

  it('normalizes to required fields alone when the form has no optional fields', () => {
    const result = computeFormCompletion([
      field('Email', { required: true, populated: true }),
      field('Resume', { required: true, populated: true, fieldType: 'file' }),
    ])
    expect(result.score).toBe(100)
  })

  it('does not count excluded fields toward the score or the missing list', () => {
    const result = computeFormCompletion([
      field('Email', { required: true, populated: true }),
      field('Gender', { required: true, populated: false }),
    ])
    expect(result.score).toBe(100)
    expect(result.missingRequired).toEqual([])
    expect(result.excludedCount).toBe(1)
  })

  it('handles a form with no fields', () => {
    expect(computeFormCompletion([]).score).toBe(0)
  })
})

describe('payload sanitization (Module 7 / privacy)', () => {
  it('sends only metadata and drops excluded fields', () => {
    const payload = toFieldMetadataPayload([
      field('Email', { required: true, populated: true }),
      field('Password', { fieldType: 'password', populated: true }),
      field('Gender', { populated: true }),
    ])
    expect(payload).toHaveLength(1)
    expect(payloadHasOnlyMetadata(payload)).toBe(true)
    expect(Object.keys(payload[0]).sort()).toEqual(['category', 'fieldType', 'key', 'label', 'populated', 'required'])
  })

  it('payloadHasOnlyMetadata rejects entries with value-like keys', () => {
    expect(payloadHasOnlyMetadata([{ key: 'email', value: 'a@b.c' }])).toBe(false)
  })
})

describe('multi-step progress (Module 7.4)', () => {
  const step = (current: number, total: number, extra: Partial<WizardStepInfo> = {}): WizardStepInfo => ({
    isMultiStep: true,
    currentStep: current,
    totalSteps: total,
    isReviewStep: false,
    isFinalStep: false,
    ...extra,
  })

  it('keeps progress when the next step renders with less information', () => {
    const merged = mergeWizardProgress(step(3, 5), {
      isMultiStep: false,
      currentStep: null,
      totalSteps: null,
      isReviewStep: false,
      isFinalStep: false,
    })
    expect(merged.currentStep).toBe(3)
    expect(merged.totalSteps).toBe(5)
    expect(merged.isMultiStep).toBe(true)
  })

  it('takes the latest review and final flags', () => {
    const merged = mergeWizardProgress(step(4, 5), step(5, 5, { isReviewStep: true }))
    expect(merged.currentStep).toBe(5)
    expect(merged.isReviewStep).toBe(true)
  })
})
