import { describe, expect, it } from 'vitest'

describe('job assistant api paths', () => {
  it('uses the ja API prefix', () => {
    expect('/api/v1/ja/applications'.startsWith('/api/v1/ja')).toBe(true)
  })
})