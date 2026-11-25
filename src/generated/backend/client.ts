import createClient from 'openapi-fetch'

import type { paths } from './schema'

export type BackendApiClient = ReturnType<typeof createBackendClient>

export function createBackendClient(
  baseUrl: string,
  fetchFn: typeof fetch = fetch,
): ReturnType<typeof createClient<paths>> {
  return createClient<paths>({ baseUrl, fetch: fetchFn })
}