import { describe, expect, it } from 'vitest'

import { INITIAL_CONNECTION_STATE, reduceConnection } from '@/core/backend/connection'

describe('reduceConnection', () => {
  it('walks configure → check → authenticated', () => {
    let state = { ...INITIAL_CONNECTION_STATE }
    state = reduceConnection(state, { type: 'CONFIGURE' })
    expect(state.status).toBe('connecting')
    state = reduceConnection(state, { type: 'CHECK_OK', sessionValid: false })
    expect(state).toEqual({ status: 'connected_unauthenticated', wasConnected: true })
    state = reduceConnection(state, { type: 'SESSION_VALID' })
    expect(state).toEqual({ status: 'authenticated', wasConnected: true })
  })

  it('fails closed into degraded and clears', () => {
    let state = reduceConnection(INITIAL_CONNECTION_STATE, { type: 'CONFIGURE' })
    state = reduceConnection(state, { type: 'CHECK_OK', sessionValid: true })
    state = reduceConnection(state, { type: 'MANIFEST_EXPIRED' })
    expect(state).toEqual({ status: 'degraded', wasConnected: true })
    state = reduceConnection(state, { type: 'CLEAR' })
    expect(state).toEqual(INITIAL_CONNECTION_STATE)
  })
})