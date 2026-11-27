import { useQuery } from '@tanstack/react-query'

import type { BackendAccountSnapshot } from '@/core/backend'
import { useBackend } from '@/features/backend/hooks'

export type AccountMe = {
  id: string
  email: string
  display_name: string | null
  verified: boolean
  status: string
  roles: string[]
  permissions: string[]
  must_change_password: boolean
  created_at: string | null
  last_login_at: string | null
}

export function accountSnapshotFromMe(me: AccountMe): BackendAccountSnapshot {
  return {
    id: me.id,
    email: me.email,
    displayName: me.display_name,
    verified: me.verified,
    roles: me.roles,
  }
}

function parseJson<T>(body: string): T {
  return JSON.parse(body) as T
}

export function useAccountMe(enabled: boolean) {
  const { request } = useBackend()

  return useQuery({
    queryKey: ['backend', 'users', 'me'],
    enabled,
    queryFn: async () => {
      const result = await request({ path: '/api/v1/users/me' })
      if (!result) throw new Error('Backend is not connected.')
      return parseJson<AccountMe>(result.body)
    },
  })
}

export async function patchAccountMe(
  request: ReturnType<typeof useBackend>['request'],
  displayName: string | null,
): Promise<AccountMe> {
  const result = await request({
    path: '/api/v1/users/me',
    method: 'PATCH',
    json: { display_name: displayName },
  })
  if (!result) throw new Error('Backend is not connected.')
  return parseJson<AccountMe>(result.body)
}

export async function changeAccountPassword(
  request: ReturnType<typeof useBackend>['request'],
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  const result = await request({
    path: '/api/v1/auth/password/change',
    method: 'POST',
    json: {
      current_password: input.currentPassword,
      new_password: input.newPassword,
      sign_out_others: true,
    },
  })
  if (!result) throw new Error('Backend is not connected.')
}
