import { describe, expect, it } from 'vitest'

import { classifySemanticGroup, groupCoverage } from '@/core/jobDetection/semanticFieldDictionary'
import { parseStepProgress } from '@/core/jobDetection/multiStepTracker'
import { confirmationBelongsToSession, pushSubmissionEvent, emptySubmissionTrace } from '@/core/jobDetection/submissionEvents'
import { gmailPermalink, buildGmailSearchQuery } from '@/core/jobDetection/gmailLinks'
import { recordFieldChange, emptyProvenance } from '@/core/jobDetection/fieldTracker'

describe('semantic field dictionary', () => {
  it('maps labels onto 12 groups without using document order', () => {
    expect(classifySemanticGroup('Search GitHub')).toBeNull()
    expect(classifySemanticGroup('Years of Experience')).toBe('experience')
    expect(classifySemanticGroup('Upload Resume')).toBe('resume')
    expect(classifySemanticGroup('Work authorization')).toBe('work_authorization')
    const coverage = groupCoverage(['Full Name', 'Email', 'City', 'Expected CTC'])
    expect(coverage.identity.present).toBe(true)
    expect(coverage.contact.present).toBe(true)
    expect(coverage.location.present).toBe(true)
    expect(coverage.compensation.present).toBe(true)
  })
})

describe('multi-step and submission helpers', () => {
  it('tracks visited steps independently of order', () => {
    const first = parseStepProgress('Step 2 of 4')
    const merged = parseStepProgress('Step 1 of 4', first)
    expect(merged.visitedSteps).toEqual([1, 2])
    expect(merged.totalSteps).toBe(4)
  })

  it('records validation failure without marking success', () => {
    const trace = pushSubmissionEvent(emptySubmissionTrace(), 'VALIDATION_FAILED', 'Required field missing')
    expect(trace.lastValidationError).toContain('Required')
    expect(trace.events.map((event) => event.type)).toEqual(['VALIDATION_FAILED'])
  })

  it('binds confirmation pages to the active job title', () => {
    expect(
      confirmationBelongsToSession({
        sessionJobTitle: 'Staff Engineer',
        sessionCompany: 'Acme',
        pageText: 'Thank you for applying to Staff Engineer at Acme',
      }),
    ).toBe(true)
  })
})

describe('gmail helpers', () => {
  it('builds a deep link and a targeted search query', () => {
    expect(gmailPermalink('thread123')).toContain('mail.google.com')
    expect(buildGmailSearchQuery({ companyName: 'Acme', jobTitle: 'Staff Engineer' })).toContain('Acme')
  })
})

describe('autofill provenance', () => {
  it('counts autofill separately from user input', () => {
    let state = recordFieldChange(emptyProvenance(), { key: 'email', source: 'autofill' })
    state = recordFieldChange(state, { key: 'name', source: 'user' })
    expect(state.autofillCount).toBe(1)
    expect(state.userCount).toBe(1)
  })
})
