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
  avatar_url?: string | null
  avatar_uploaded?: boolean
}

export type AuthSession = {
  id: string
  current: boolean
  remember: boolean
  created_at: string
  last_seen_at: string
  expires_at: string
  user_agent: string | null
}

export type LinkedIdentity = {
  provider: string
}

export type NotificationItem = {
  id: string
  kind: string
  title: string
  body: string
  read_at: string | null
  created_at: string
}

export function accountSnapshotFromMe(me: AccountMe): BackendAccountSnapshot {
  return {
    id: me.id,
    email: me.email,
    displayName: me.display_name,
    verified: me.verified,
    roles: me.roles,
    avatarUrl: me.avatar_url ?? null,
    avatarUploaded: me.avatar_uploaded === true,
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

export function useAuthSessions(enabled: boolean) {
  const { request } = useBackend()
  return useQuery({
    queryKey: ['backend', 'auth', 'sessions'],
    enabled,
    queryFn: async () => {
      const result = await request({ path: '/api/v1/auth/sessions' })
      if (!result) throw new Error('Backend is not connected.')
      return parseJson<AuthSession[]>(result.body)
    },
  })
}

export function useLinkedIdentities(enabled: boolean) {
  const { request } = useBackend()
  return useQuery({
    queryKey: ['backend', 'auth', 'identities'],
    enabled,
    queryFn: async () => {
      const result = await request({ path: '/api/v1/auth/identities' })
      if (!result) throw new Error('Backend is not connected.')
      return parseJson<LinkedIdentity[]>(result.body)
    },
  })
}

export function useNotificationsInbox(enabled: boolean) {
  const { request } = useBackend()
  return useQuery({
    queryKey: ['backend', 'notifications'],
    enabled,
    queryFn: async () => {
      const result = await request({ path: '/api/v1/notifications?limit=20' })
      if (!result) throw new Error('Backend is not connected.')
      return parseJson<NotificationItem[]>(result.body)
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

export async function uploadAccountAvatar(
  request: ReturnType<typeof useBackend>['request'],
  file: File,
): Promise<AccountMe> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  const result = await request({
    path: '/api/v1/users/me/avatar',
    method: 'POST',
    uploadFile: {
      fieldName: 'file',
      filename: file.name || 'avatar.jpg',
      mimeType: file.type || 'image/jpeg',
      base64: btoa(binary),
    },
  })
  if (!result) throw new Error('Backend is not connected.')
  return parseJson<AccountMe>(result.body)
}

export async function deleteAccountAvatar(
  request: ReturnType<typeof useBackend>['request'],
): Promise<AccountMe> {
  const result = await request({ path: '/api/v1/users/me/avatar', method: 'DELETE' })
  if (!result) throw new Error('Backend is not connected.')
  return parseJson<AccountMe>(result.body)
}

export async function revokeAuthSession(
  request: ReturnType<typeof useBackend>['request'],
  sessionId: string,
): Promise<void> {
  const result = await request({
    path: `/api/v1/auth/sessions/${sessionId}`,
    method: 'DELETE',
  })
  if (!result) throw new Error('Backend is not connected.')
}

export async function revokeOtherAuthSessions(
  request: ReturnType<typeof useBackend>['request'],
): Promise<void> {
  const result = await request({
    path: '/api/v1/auth/sessions/revoke-others',
    method: 'POST',
  })
  if (!result) throw new Error('Backend is not connected.')
}

export async function deactivateAccount(
  request: ReturnType<typeof useBackend>['request'],
): Promise<AccountMe> {
  const result = await request({
    path: '/api/v1/users/me/deactivate',
    method: 'POST',
  })
  if (!result) throw new Error('Backend is not connected.')
  return parseJson<AccountMe>(result.body)
}

export async function deleteAccountPermanently(
  request: ReturnType<typeof useBackend>['request'],
): Promise<void> {
  const result = await request({
    path: '/api/v1/users/me',
    method: 'DELETE',
  })
  if (!result) throw new Error('Backend is not connected.')
}
