import { useCallback } from 'react'

import { parseBackendProblem } from '@/core/backend/problem'
import { useAdminStepUpOptional } from '@/features/admin-console/AdminStepUp'
import { AdminRequestError } from '@/features/admin-console/format'
import { useBackendContext } from '@/features/backend/BackendContext'

function parseBody(body: string): unknown {
  if (!body) return null
  try {
    return JSON.parse(body) as unknown
  } catch {
    return body
  }
}

export type AdminRequestInit = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  json?: unknown
  headers?: Record<string, string>
  query?: string
  responseEncoding?: 'text' | 'base64'
  stepUp?: boolean
}

export type AdminRequestResult<T> = {
  data: T
  status: number
  headers: Record<string, string>
}

export function useAdminRequest() {
  const { request } = useBackendContext()
  const stepUp = useAdminStepUpOptional()

  const send = useCallback(
    async <T>(path: string, init?: AdminRequestInit): Promise<AdminRequestResult<T>> => {
      const method = init?.method ?? 'GET'
      const needsStepUp = init?.stepUp === true
      if (needsStepUp && stepUp && !stepUp.unlocked) {
        stepUp.requestUnlock()
        throw new AdminRequestError('Confirm your password to make this change.', 403, 'auth.step_up_required')
      }
      const query = init?.query ? (path.includes('?') ? `&${init.query}` : `?${init.query}`) : ''
      const headers: Record<string, string> = { ...init?.headers }
      if (needsStepUp) Object.assign(headers, stepUp?.headers() ?? {})
      const result = await request({
        path: `/api/v1/admin${path}${query}`,
        method,
        json: init?.json,
        headers: Object.keys(headers).length ? headers : undefined,
        responseEncoding: init?.responseEncoding,
      })
      if (!result) throw new Error('Backend is not connected.')
      if (result.status >= 400) {
        const problem = parseBackendProblem(result.body)
        const stepUpCode = problem.code === 'auth.step_up_required' || problem.code === 'auth.step.up.required'
        if (stepUpCode) stepUp?.requestUnlock()
        throw new AdminRequestError(problem.detail, result.status, stepUpCode ? 'auth.step_up_required' : problem.code)
      }
      const data = (
        init?.responseEncoding === 'base64' ? result.body : parseBody(result.body)
      ) as T
      return { data, status: result.status, headers: result.headers }
    },
    [request, stepUp],
  )

  const admin = useCallback(
    async <T>(path: string, init?: AdminRequestInit) => {
      const result = await send<T>(path, init)
      return result.data
    },
    [send],
  )

  return { admin, send }
}
