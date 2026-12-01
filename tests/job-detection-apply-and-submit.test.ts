// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import {
  applyClickEffect,
  classifyApplyCandidate,
  classifyApplyDestination,
  scanConfirmationPhrases,
  shouldAutoMarkApplied,
  type ApplyCandidate,
} from '@/core/jobDetection'
import { classifyButtonIntent } from '@/core/jobDetection/submissionDetector'
import type { FormAnalysisResult } from '@/core/jobDetection/types'

const PAGE = 'https://careers.example.com/jobs/4412-backend-engineer'

function candidate(text: string, extra: Partial<ApplyCandidate> = {}): ApplyCandidate {
  return {
    text,
    visible: true,
    enabled: true,
    insideJobDetail: true,
    pageIsDetail: true,
    destination: 'same_page',
    ...extra,
  }
}

describe('apply dictionary (Module 6)', () => {
  it('accepts explicit apply labels without extra context', () => {
    expect(classifyApplyCandidate(candidate('Apply now')).intent).toBe('APPLY_CONFIRMED')
    expect(classifyApplyCandidate(candidate('Easy Apply')).intent).toBe('APPLY_CONFIRMED')
    expect(classifyApplyCandidate(candidate('Apply for this job →')).intent).toBe('APPLY_CONFIRMED')
  })

  it('treats ambiguous labels as ambiguous without destination context', () => {
    const decision = classifyApplyCandidate(candidate("I'm Interested", { destination: 'same_page' }))
    expect(decision.intent).toBe('APPLY_AMBIGUOUS')
    expect(decision.reason).toBe('ambiguous_label_needs_context')
  })

  it('accepts ambiguous labels when the page is a detail page and the destination is an apply path', () => {
    const decision = classifyApplyCandidate(
      candidate('Get Started', { destination: 'apply_path' }),
    )
    expect(decision.intent).toBe('APPLY_CONFIRMED')
  })

  it('keeps "Join Our Talent Community" ambiguous on a listing card', () => {
    const decision = classifyApplyCandidate(
      candidate('Join Our Talent Community', { pageIsDetail: false, insideJobDetail: false, destination: 'external' }),
    )
    expect(decision.intent).toBe('APPLY_AMBIGUOUS')
  })

  it('rejects apply-like labels that are not job applications', () => {
    expect(classifyApplyCandidate(candidate('Apply filters')).intent).toBe('NOT_APPLY')
    expect(classifyApplyCandidate(candidate('Apply coupon')).intent).toBe('NOT_APPLY')
    expect(classifyApplyCandidate(candidate('Apply for job alerts')).intent).toBe('NOT_APPLY')
    expect(classifyApplyCandidate(candidate('Save job')).intent).toBe('NOT_APPLY')
  })

  it('never treats hidden or disabled controls as actionable', () => {
    expect(classifyApplyCandidate(candidate('Apply now', { visible: false })).reason).toBe('not_visible')
    expect(classifyApplyCandidate(candidate('Apply now', { enabled: false })).reason).toBe('disabled')
  })

  it('uses portal-specific labels when the portal config supplies them', () => {
    const decision = classifyApplyCandidate(
      candidate('Start my application', { portalLabels: ['Start my application'], destination: 'apply_path' }),
    )
    expect(decision.intent).toBe('APPLY_CONFIRMED')
  })

  it('does not treat a card-level Apply on a listing as an application', () => {
    const decision = classifyApplyCandidate(
      candidate('Apply now', { pageIsDetail: false, insideJobDetail: false, destination: 'same_page' }),
    )
    expect(decision.intent).toBe('NOT_APPLY')
  })

  it('classifies destinations relative to the current page', () => {
    expect(classifyApplyDestination('/jobs/4412/apply', PAGE)).toBe('apply_path')
    expect(classifyApplyDestination('https://other.example.net/x', PAGE)).toBe('external')
    expect(classifyApplyDestination(null, PAGE)).toBe('same_page')
    expect(classifyApplyDestination('javascript:void(0)', PAGE)).toBe('same_page')
  })

  it('clicking Apply starts the session but never changes job status', () => {
    const effect = applyClickEffect(classifyApplyCandidate(candidate('Apply now')))
    expect(effect).toEqual({ progressState: 'APPLICATION_STARTED', changesJobStatus: false })
    const ambiguous = applyClickEffect(classifyApplyCandidate(candidate("I'm Interested")))
    expect(ambiguous.progressState).toBeNull()
    expect(ambiguous.changesJobStatus).toBe(false)
  })
})

describe('final-submit context (Module 8.1)', () => {
  const emptyForm = {
    hasApplicationForm: true,
    populatedFields: 0,
    candidateFieldsPopulated: 0,
    resume: { uploaded: false },
    wizard: { isFinalStep: false, isReviewStep: false },
  } as unknown as FormAnalysisResult

  function button(text: string, attrs: Record<string, string> = {}): Element {
    const el = document.createElement('button')
    el.textContent = text
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    document.body.appendChild(el)
    return el
  }

  it.each(['Next', 'Continue', 'Save and Continue', 'Review'])('"%s" is never the final submit', (label) => {
    document.body.innerHTML = ''
    const form = document.createElement('form')
    document.body.appendChild(form)
    const el = document.createElement('button')
    el.textContent = label
    form.appendChild(el)
    const intent = classifyButtonIntent(el, { ...emptyForm, populatedFields: 5 } as FormAnalysisResult)
    expect(intent).not.toBe('FINAL_SUBMIT')
  })

  it('"Submit application" inside a filled form is the final submit', () => {
    document.body.innerHTML = ''
    const el = button('Submit application')
    const intent = classifyButtonIntent(el, { ...emptyForm, populatedFields: 5 } as FormAnalysisResult)
    expect(intent).toBe('FINAL_SUBMIT')
  })

  it('"I\'m Interested" is no longer an open-apply intent', () => {
    document.body.innerHTML = ''
    const el = button("I'm Interested")
    expect(classifyButtonIntent(el, emptyForm)).toBe('NONE')
  })

  it.each(['Apply', 'Apply now', 'Submit', 'Submit application', 'Send application', 'Confirm and apply'])(
    '"%s" on a review path is the final submit',
    (label) => {
      document.body.innerHTML = ''
      const el = button(label)
      const intent = classifyButtonIntent(el, emptyForm, {
        pageUrl: 'https://careers.example.com/jobs/4412/apply/abc/review',
      })
      expect(intent).toBe('FINAL_SUBMIT')
    },
  )

  it('"Apply now" on a posting is still open-apply, not a final submit', () => {
    document.body.innerHTML = ''
    const el = button('Apply now')
    expect(classifyButtonIntent(el, emptyForm, { pageUrl: PAGE })).toBe('OPEN_APPLY')
  })
})

describe('auto-mark applied on high-confidence final apply', () => {
  it('requires a final submit, identity ≥ 70, and a title', () => {
    expect(
      shouldAutoMarkApplied({
        buttonIntent: 'FINAL_SUBMIT',
        jobIdentityConfidence: 85,
        title: 'Backend Engineer',
      }),
    ).toBe(true)
    expect(
      shouldAutoMarkApplied({
        buttonIntent: 'OPEN_APPLY',
        jobIdentityConfidence: 85,
        title: 'Backend Engineer',
      }),
    ).toBe(false)
    expect(
      shouldAutoMarkApplied({
        buttonIntent: 'FINAL_SUBMIT',
        jobIdentityConfidence: 69,
        title: 'Backend Engineer',
      }),
    ).toBe(false)
    expect(
      shouldAutoMarkApplied({
        buttonIntent: 'FINAL_SUBMIT',
        jobIdentityConfidence: 90,
        title: '  ',
      }),
    ).toBe(false)
  })
})

describe('confirmation false positives (Module 9.2)', () => {
  const PHRASES: ReadonlyArray<[string, RegExp]> = [
    ['Thank you for applying', /\bthank(?:s|\s+you)\s+for\s+(?:applying|your\s+application)\b/i],
    ['Application submitted successfully', /\bapplication\s+(?:was\s+|has\s+been\s+)?submitted(?:\s+successfully)?\b/i],
    ['You have applied', /\byou(?:'ve|\s+have)\s+(?:already\s+)?applied(?:\s+for\s+this\s+(?:job|role|position))?\b/i],
  ]

  it.each([
    ['Your profile has been saved. Application submitted successfully is not shown here.', 'Application submitted successfully'],
    ['Your draft saved. You have applied for these filters.', 'You have applied'],
    ['Job alert active. Thank you for applying to our newsletter.', 'Thank you for applying'],
  ])('excludes phrases in unrelated context: %s', (text) => {
    const result = scanConfirmationPhrases(text, PHRASES)
    expect(result.excluded.length + result.matched.length).toBeGreaterThan(0)
    expect(result.matched).toEqual([])
  })

  it('accepts a real success message', () => {
    const result = scanConfirmationPhrases('Thank you for applying. Your application has been received.', PHRASES)
    expect(result.matched).toContain('Thank you for applying')
    expect(result.excluded).toEqual([])
  })

  it('does not treat a generic thank-you without application context as confirmation', () => {
    const result = scanConfirmationPhrases('Thank you for visiting our careers site.', PHRASES)
    expect(result.matched).toEqual([])
  })
})
