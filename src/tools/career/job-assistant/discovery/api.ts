import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useBackendContext } from '@/features/backend/BackendContext'

export type ListingRow = {
  id: string
  source: string
  title: string
  company: string | null
  location: string | null
  url: string | null
  watchlisted: boolean
  posted_at: string | null
}

export type SavedSearchRow = {
  id: string
  name: string
  source: string
  query: string
  enabled: boolean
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

export function useDiscoveryRequest() {
  const { request } = useBackendContext()

  return async <T>(path: string, init?: { method?: string; json?: unknown }) => {
    const result = await request({
      path: `/api/v1/discovery${path}`,
      method: (init?.method as 'GET' | 'POST' | 'PATCH' | 'DELETE') ?? 'GET',
      json: init?.json,
    })
    if (!result) throw new Error('Backend is not connected.')
    if (result.status >= 400) {
      throw new Error(problemDetail(result.body) ?? `Discovery request failed (${result.status})`)
    }
    if (result.status === 204) return null as T
    return parseBody(result.body) as T
  }
}

export function useDiscoveryListings() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'listings'],
    queryFn: () => discovery<ListingRow[]>('/listings'),
  })
}

export function useSavedSearches() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'saved-searches'],
    queryFn: () => discovery<SavedSearchRow[]>('/saved-searches'),
  })
}

export function useDiscoverySources() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'sources'],
    queryFn: () => discovery<{ sources: string[] }>('/sources'),
  })
}

export function useCreateSavedSearch() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; source: string; query: string }) =>
      discovery<SavedSearchRow>('/saved-searches', { method: 'POST', json: input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery'] }),
  })
}

export function useRefreshSavedSearch() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      discovery<ListingRow[]>(`/saved-searches/${id}/refresh`, { method: 'POST' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery'] }),
  })
}

export function useAddWatchlist() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (listingId: string) =>
      discovery<ListingRow>('/watchlist', { method: 'POST', json: { listing_id: listingId } }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery'] }),
  })
}