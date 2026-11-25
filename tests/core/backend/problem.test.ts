import { describe, expect, it } from 'vitest'

import { parseBackendProblem } from '@/core/backend/problem'

describe('parseBackendProblem', () => {
  it('maps RFC7807 invalid credentials to a readable message', () => {
    const raw = JSON.stringify({
      type: 'urn:bt:problem:auth.invalid_credentials',
      title: 'Authentication required',
      status: 401,
      code: 'auth.invalid_credentials',
      detail: 'The email or password is incorrect.',
      instance: '/api/v1/auth/login',
    })
    const parsed = parseBackendProblem(raw)
    expect(parsed.title).toBe('Couldn’t sign in')
    expect(parsed.detail).toBe('The email or password is incorrect.')
    expect(parsed.hint).toMatch(/create an account/i)
    expect(parsed.field).toBe('password')
  })

  it('keeps plain text when the body is not JSON', () => {
    expect(parseBackendProblem('Host permission was not granted.').detail).toBe(
      'Host permission was not granted.',
    )
  })

  it('recovers known copy from a plain API detail', () => {
    const parsed = parseBackendProblem('The email or password is incorrect.')
    expect(parsed.title).toBe('Couldn’t sign in')
    expect(parsed.code).toBe('auth.invalid_credentials')
  })

  it('maps password policy errors from field list', () => {
    const raw = JSON.stringify({
      type: 'urn:bt:problem:auth.password_rejected',
      title: 'Choose a stronger password',
      status: 422,
      code: 'auth.password_rejected',
      detail: 'Use at least 10 characters.',
      errors: [{ field: 'password', message: 'Use at least 10 characters.' }],
    })
    const parsed = parseBackendProblem(raw)
    expect(parsed.title).toBe('Choose a stronger password')
    expect(parsed.detail).toBe('Use at least 10 characters.')
    expect(parsed.field).toBe('password')
  })
})