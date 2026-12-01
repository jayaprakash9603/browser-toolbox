import { describe, expect, it } from 'vitest'

import { FEATURE_FLAGS } from '@/core/jobDetection/featureFlags'
import { ALLOWED_OUTBOUND_KEYS, buildOutboundEvent, stripUrl } from '@/core/jobDetection/sanitizeOutbound'

const CANARY = 'CANARY-PW-123'

function baseEvent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    idempotencyKey: 'ja_applied_session_01_https://acme.test/jobs/1',
    sessionId: 'session_01',
    eventType: 'JOB_VIEWED',
    state: 'VIEWING_JOB',
    classification: 'JOB_DETAILS',
    timestamp: '2026-12-01T10:00:00.000Z',
    job: {
      jobTitle: 'Backend Engineer',
      companyName: 'Acme',
      originalJobUrl: 'https://acme.test/jobs/1?token=SECRET-TOKEN',
      jobDescription: 'Build services.',
    },
    identifiers: { jobId: 'J-1' },
    formSummary: { totalFields: 4, populatedFields: 2 },
    submission: { buttonText: 'Apply', matchedPhrases: ['thank you'] },
    confidence: { overallScore: 74, jobIdentityConfidence: 74 },
    fieldMetadata: [
      { key: 'email', category: 'contact', fieldType: 'email', label: 'Email', required: true, populated: true, value: CANARY },
    ],
    ...overrides,
  }
}

describe('outbound sanitiser', () => {
  it('drops typed values and unknown keys, even when they carry a canary', () => {
    const out = buildOutboundEvent(baseEvent({ typedValue: CANARY, password: CANARY }))
    expect(JSON.stringify(out)).not.toContain(CANARY)
    expect(Object.keys(out).every((key) => ALLOWED_OUTBOUND_KEYS.includes(key))).toBe(true)
  })

  it('strips query strings and fragments from job URLs', () => {
    const out = buildOutboundEvent(baseEvent())
    expect((out.job as Record<string, unknown>).originalJobUrl).toBe('https://acme.test/jobs/1')
    expect(JSON.stringify(out)).not.toContain('SECRET-TOKEN')
  })

  it('adds the envelope: event id, sequence, schema version and rule set version', () => {
    const first = buildOutboundEvent(baseEvent())
    const second = buildOutboundEvent(baseEvent({ sessionId: 'session_01' }))
    expect(first.eventId).toBe(first.idempotencyKey)
    expect(first.schemaVersion).toBe(1)
    expect(typeof first.ruleSetVersion).toBe('string')
    expect(second.seq as number).toBeGreaterThan(first.seq as number)
  })

  it('keeps confidence as integers from 0 to 100', () => {
    const out = buildOutboundEvent(baseEvent({ confidence: { overallScore: 150, jobIdentityConfidence: 73.6 } }))
    expect(out.confidence).toEqual({ overallScore: 100, jobIdentityConfidence: 74 })
  })

  it('sends no field definitions while the field-inventory flag is off', () => {
    expect(FEATURE_FLAGS.fieldInventory).toBe(false)
    const out = buildOutboundEvent(baseEvent())
    expect(out.fieldMetadata).toBeUndefined()
    expect(JSON.stringify(out)).not.toContain(CANARY)
  })

  it('keeps stage index only when it is a valid integer', () => {
    expect(buildOutboundEvent(baseEvent({ stageIndex: 3 })).stageIndex).toBe(3)
    expect(buildOutboundEvent(baseEvent({ stageIndex: 3.5 })).stageIndex).toBeUndefined()
    expect(buildOutboundEvent(baseEvent({ stageIndex: 500 })).stageIndex).toBeUndefined()
  })

  it('stripUrl rejects non-http schemes and keeps only the origin and path', () => {
    expect(stripUrl('file:///etc/passwd')).toBeUndefined()
    expect(stripUrl('https://acme.test/jobs/2?session=abc#top')).toBe('https://acme.test/jobs/2')
    expect(stripUrl('not a url')).toBeUndefined()
  })
})
