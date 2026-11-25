import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useBackendContext } from '@/features/backend/BackendContext'

export type JobRow = {
  id: string
  title: string
  company_name: string | null
  company_id: string | null
  location: string | null
  source: string | null
  url: string | null
  created_at: string
}

export type ApplicationRow = {
  id: string
  title: string | null
  status: string
  job_id: string | null
  company_id: string | null
  applied_at: string | null
  created_at: string
  updated_at: string
}

export type ResumeRow = {
  id: string
  label: string
  created_at: string
  parsed?: Record<string, unknown>
}

export type AutofillMemory = {
  global: Record<string, string>
  pages: Record<string, unknown>
  source: string
}

export type Page<T> = {
  data: T[]
  page: { limit: number; next_cursor: string | null; has_more: boolean }
}

function parseBody(body: string): unknown {
  if (!body) return null
  try {
    return JSON.parse(body) as unknown
  } catch {
    return body
  }
}

function problemDetail(body: string): string | undefined {
  const parsed = parseBody(body)
  if (typeof parsed === 'object' && parsed && 'detail' in parsed) {
    return String((parsed as { detail?: string }).detail)
  }
  return undefined
}

export function useJaRequest() {
  const { request } = useBackendContext()

  return async <T>(path: string, init?: { method?: string; json?: unknown }) => {
    const result = await request({
      path: `/api/v1/ja${path}`,
      method: (init?.method as 'GET' | 'POST' | 'PATCH' | 'DELETE') ?? 'GET',
      json: init?.json,
    })
    if (!result) throw new Error('Backend is not connected.')
    if (result.status >= 400) {
      throw new Error(problemDetail(result.body) ?? `JA request failed (${result.status})`)
    }
    if (result.status === 204) return null as T
    return parseBody(result.body) as T
  }
}

export function useApplications() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'applications'],
    queryFn: () => ja<Page<ApplicationRow>>('/applications?limit=200'),
  })
}

export function useTransitionApplication() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      ja<ApplicationRow>(`/applications/${input.id}/transition`, {
        method: 'POST',
        json: { status: input.status },
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['ja', 'applications'] }),
  })
}

export function useUndoApplication() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ja<ApplicationRow>(`/applications/${id}/undo`, { method: 'POST' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['ja', 'applications'] }),
  })
}

export function useQuickAddJob() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { title: string; company_name?: string; location?: string; url?: string }) =>
      ja<JobRow>('/jobs', { method: 'POST', json: input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['ja'] }),
  })
}

export function useCreateApplication() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { title: string; job_id?: string; status?: string }) =>
      ja<ApplicationRow>('/applications', { method: 'POST', json: input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['ja', 'applications'] }),
  })
}

export function useAutofillProfile() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'profile', 'autofill-memory'],
    queryFn: () => ja<AutofillMemory>('/profile/autofill-memory'),
  })
}

export function useResumes() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'resumes'],
    queryFn: () => ja<Page<ResumeRow>>('/resumes?limit=50'),
  })
}

export function useSaveResume() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { label: string; summary?: string }) =>
      ja<ResumeRow>('/resumes', {
        method: 'POST',
        json: { label: input.label, parsed: input.summary ? { summary: input.summary } : {} },
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['ja', 'resumes'] }),
  })
}