import { afterEach, describe, expect, it } from 'vitest'

import {
  clearSession,
  getAccount,
  sessionValid,
  setAccount,
  setSession,
} from '@/chrome/background/backend/session'
import { accountSnapshotFromMe } from '@/features/backend/account/api'
import { profileInitials } from '@/features/backend/profileInitials'

const account = {
  id: 'u1',
  email: 'jp@example.com',
  displayName: 'Jordan Patel',
  verified: true,
  roles: ['user'],
  avatarUrl: null,
  avatarUploaded: false,
}

afterEach(() => {
  clearSession()
})

describe('session account snapshot', () => {
  it('updates the signed-in account without clearing the token', () => {
    setSession('token', Date.now() + 60_000, account)
    expect(sessionValid()).toBe(true)
    setAccount({ ...account, displayName: 'JP' })
    expect(getAccount()?.displayName).toBe('JP')
    expect(sessionValid()).toBe(true)
  })

  it('ignores account updates when there is no session', () => {
    setAccount(account)
    expect(getAccount()).toBeNull()
  })
})

describe('account snapshot helpers', () => {
  it('maps GET /users/me onto the panel snapshot', () => {
    expect(
      accountSnapshotFromMe({
        id: 'u1',
        email: 'jp@example.com',
        display_name: 'Jordan Patel',
        verified: true,
        status: 'active',
        roles: ['user'],
        permissions: ['read'],
        must_change_password: false,
        created_at: null,
        last_login_at: null,
      }),
    ).toEqual(account)
  })

  it('derives initials from the display name', () => {
    expect(profileInitials(account)).toBe('JP')
    expect(profileInitials({ email: 'cy@example.com', displayName: null })).toBe('CY')
  })
})
