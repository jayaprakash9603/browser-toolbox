import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import type { BackendHttpResult, BackendPublicState, BackendUploadFile } from '@/core/backend'
import { UNAVAILABLE_CONTEXT, type AvailabilityContext } from '@/core/registry/availability'
import { toolRegistry } from '@/core/registry'

import { backendRequest, fetchBackendState, subscribeBackendBroadcast } from './backendClient'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
})

interface BackendContextValue {
  state: BackendPublicState
  availability: AvailabilityContext
  request: (input: {
    path: string
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    headers?: Record<string, string>
    body?: string
    json?: unknown
    uploadFile?: BackendUploadFile
    responseEncoding?: 'text' | 'base64'
    idempotencyKey?: string
  }) => Promise<BackendHttpResult | undefined>
  refresh: () => Promise<void>
}

const DEFAULT_STATE: BackendPublicState = {
  connection: 'unconfigured',
  wasConnected: false,
  manifest: null,
  configVersion: null,
  session: null,
  account: null,
  settings: { baseUrl: null, disabledModules: [] },
  pendingOutbox: 0,
  diagnostics: { lastError: null, log: [] },
}

const BackendContext = createContext<BackendContextValue>({
  state: DEFAULT_STATE,
  availability: UNAVAILABLE_CONTEXT,
  request: async () => undefined,
  refresh: async () => undefined,
})

function toAvailabilityContext(state: BackendPublicState): AvailabilityContext {
  return {
    connection: state.connection,
    manifest: state.manifest,
    session: state.session,
    disabledModules: new Set(state.settings.disabledModules),
  }
}

export function BackendProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<BackendPublicState>(DEFAULT_STATE)

  const refresh = useCallback(async () => {
    const next = await fetchBackendState()
    if (next) setState(next)
  }, [])

  useLayoutEffect(() => {
    void refresh()
    return subscribeBackendBroadcast((next) => setState(next))
  }, [refresh])

  const availability = useMemo(() => toAvailabilityContext(state), [state])

  useLayoutEffect(() => {
    toolRegistry.setAvailabilityContext(availability)
  }, [availability])

  useEffect(() => {
    const interval = window.setInterval(() => toolRegistry.refreshAvailability(), 15_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (
      state.connection === 'authenticated' ||
      state.connection === 'connected_unauthenticated'
    ) {
      void import('@/features/backend-sync/replayOutbox').then((m) => m.replayOutboxWhenConnected())
    }
  }, [state.connection])

  const request = useCallback(
    (input: Parameters<BackendContextValue['request']>[0]) => backendRequest(input),
    [],
  )

  const value = useMemo(
    () => ({ state, availability, request, refresh }),
    [state, availability, request, refresh],
  )

  return (
    <QueryClientProvider client={queryClient}>
      <BackendContext.Provider value={value}>{children}</BackendContext.Provider>
    </QueryClientProvider>
  )
}

// The context hook intentionally lives beside its provider for a stable public API.
// eslint-disable-next-line react-refresh/only-export-components
export function useBackendContext(): BackendContextValue {
  return useContext(BackendContext)
}