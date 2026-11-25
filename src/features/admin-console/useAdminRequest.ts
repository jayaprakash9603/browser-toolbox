import { useCallback } from 'react'

import { useBackendContext } from '@/features/backend/BackendContext'

function parseBody(body: string): unknown {
  if (!body) return null
  try {
    return JSON.parse(body) as unknown
  } catch {
    return body
  }
}

export function useAdminRequest() {
  const { request } = useBackendContext()

  return useCallback(
    async <T>(path: string, init?: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; json?: unknown }) => {
      const result = await request({
        path: `/api/v1/admin${path}`,
        method: init?.method ?? 'GET',
        json: init?.json,
      })
      if (!result) throw new Error('Backend is not connected.')
      if (result.status >= 400) {
        const problem = parseBody(result.body)
        if (typeof problem === 'object' && problem && 'detail' in problem) {
          throw new Error(String((problem as { detail?: string }).detail))
        }
        throw new Error(`Request failed (${result.status})`)
      }
      return parseBody(result.body) as T
    },
    [request],
  )
}