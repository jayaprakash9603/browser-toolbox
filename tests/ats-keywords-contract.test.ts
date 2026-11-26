import { describe, expect, it } from 'vitest'

import {
  ATS_MAX_SELECTION_CHARS,
  atsKeywordEventSchema,
  checkAtsSelection,
  isGroundedKeyword,
} from '@/core/ats-keywords/contract'

describe('ATS keyword selection checks', () => {
  it('rejects empty and whitespace-only selections', () => {
    expect(checkAtsSelection('')).toEqual({ ok: false, reason: 'empty' })
    expect(checkAtsSelection('   \n\t ')).toEqual({ ok: false, reason: 'empty' })
    expect(checkAtsSelection(null)).toEqual({ ok: false, reason: 'empty' })
  })

  it('trims valid selections and reports oversize ones instead of truncating', () => {
    expect(checkAtsSelection('  Python developer  ')).toEqual({ ok: true, text: 'Python developer' })
    const oversize = 'a'.repeat(ATS_MAX_SELECTION_CHARS + 1)
    expect(checkAtsSelection(oversize)).toEqual({ ok: false, reason: 'too_long' })
    expect(checkAtsSelection('a'.repeat(ATS_MAX_SELECTION_CHARS)).ok).toBe(true)
  })
})

describe('ATS keyword grounding', () => {
  const selection = 'Senior Python developer with FastAPI\n  and PostgreSQL experience.'

  it('accepts keywords that occur in the selection regardless of case and spacing', () => {
    expect(isGroundedKeyword('python', selection)).toBe(true)
    expect(isGroundedKeyword('FastAPI', selection)).toBe(true)
    expect(isGroundedKeyword('fastapi and postgresql', selection)).toBe(true)
  })

  it('rejects invented or empty keywords', () => {
    expect(isGroundedKeyword('Kubernetes', selection)).toBe(false)
    expect(isGroundedKeyword('   ', selection)).toBe(false)
  })
})

describe('ATS keyword event schema', () => {
  it('accepts a well-formed keyword and rejects an unknown category', () => {
    const good = { seq: 1, text: 'Python', category: 'technical_skill', excerpt: null }
    expect(atsKeywordEventSchema.safeParse(good).success).toBe(true)
    expect(atsKeywordEventSchema.safeParse({ ...good, category: 'secret' }).success).toBe(false)
    expect(atsKeywordEventSchema.safeParse({ ...good, text: '' }).success).toBe(false)
  })
})
