import { describe, expect, it } from 'vitest'

import { INITIAL_CONNECTION_STATE, reduceConnection } from '@/core/backend/connection'

describe('reduceConnection', () => {
  it('moves unconfigured → connecting on configure', () => {
    const next = reduceConnection(INITIAL_CONNECTION_STATE, { type: 'CONFIGURE' })
    expect(next.status).toBe('connecting')
  })

  it('authenticates after session valid', () => {
    let state = reduceConnection(INITIAL_CONNECTION_STATE, { type: 'CONFIGURE' })
    state = reduceConnection(state, { type: 'CHECK_OK', sessionValid: false })
    state = reduceConnection(state, { type: 'SESSION_VALID' })
    expect(state.status).toBe('authenticated')
  })
})