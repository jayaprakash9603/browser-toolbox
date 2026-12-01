export type CollectionParams = {
  limit?: number
  cursor?: string | null
  sort?: string
  q?: string
  filters?: Record<string, string | undefined | null>
}

export function buildCollectionQuery(params: CollectionParams): string {
  const search = new URLSearchParams()
  if (params.limit != null) search.set('limit', String(params.limit))
  if (params.cursor) search.set('cursor', params.cursor)
  if (params.sort) search.set('sort', params.sort)
  const query = params.q?.trim()
  if (query) search.set('q', query)
  for (const [key, value] of Object.entries(params.filters ?? {})) {
    if (value) search.set(key, value)
  }
  return search.toString()
}

export function toggleSort(current: string, field: string): string {
  if (current === `-${field}`) return field
  if (current === field) return `-${field}`
  return `-${field}`
}

export function sortState(current: string, field: string): 'ascending' | 'descending' | 'none' {
  if (current === field) return 'ascending'
  if (current === `-${field}`) return 'descending'
  return 'none'
}
