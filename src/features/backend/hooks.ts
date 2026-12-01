import { useCallback, useEffect, useState } from 'react'

import type { BackendAccountSnapshot, BackendPublicState } from '@/core/backend'
import { sendMessageRequired } from '@/core/messaging/requireMessage'
import { isFeatureEnabled, type Availability } from '@/core/registry/availability'
import { toolRegistry } from '@/core/registry'

import { useBackendContext } from './BackendContext'

export function useBackend() {
  return useBackendContext()
}

export function useAuth() {
  const { state, refresh } = useBackendContext()

  const login = useCallback(
    async (email: string, password: string, remember = true) => {
      const next = await sendMessageRequired<BackendPublicState>({
        type: 'BACKEND_LOGIN',
        email,
        password,
        remember,
      })
      if (next.connection !== 'authenticated') {
        throw new Error(
          'Signed in on the server, but the extension is not connected. Use Settings → Integrations → Save & connect.',
        )
      }
      await refresh()
    },
    [refresh],
  )

  const loginWithGoogle = useCallback(
    async (remember = true) => {
      const next = await sendMessageRequired<BackendPublicState>({
        type: 'BACKEND_GOOGLE_LOGIN',
        remember,
      })
      if (next.connection !== 'authenticated') {
        throw new Error(
          'Signed in on the server, but the extension is not connected. Use Settings → Integrations → Save & connect.',
        )
      }
      await refresh()
    },
    [refresh],
  )

  const logout = useCallback(async () => {
    await sendMessageRequired({ type: 'BACKEND_LOGOUT' })
    await refresh()
  }, [refresh])

  const register = useCallback(async (email: string, password: string, displayName?: string) => {
    await sendMessageRequired({ type: 'BACKEND_REGISTER', email, password, displayName })
  }, [])

  const syncAccount = useCallback(
    async (account: BackendAccountSnapshot) => {
      await sendMessageRequired({ type: 'BACKEND_SET_ACCOUNT', account })
      await refresh()
    },
    [refresh],
  )

  return {
    account: state.account,
    session: state.session,
    connection: state.connection,
    login,
    loginWithGoogle,
    logout,
    register,
    syncAccount,
    isAuthenticated: state.connection === 'authenticated',
  }
}

export function useCapabilities() {
  const { state } = useBackendContext()
  return state.manifest
}

export function useFeatureFlag(featureKey: string): boolean {
  const { availability } = useBackendContext()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(interval)
  }, [])

  return isFeatureEnabled(availability, now, featureKey)
}

export function useToolAvailability(toolId: string): Availability | undefined {
  const revision = useToolRegistryVersion()
  void revision
  return toolRegistry.availability(toolId)
}

export function useToolRegistryVersion(): number {
  const [revision, setRevision] = useState(() => toolRegistry.getRevision())
  useEffect(() => toolRegistry.subscribe(() => setRevision(toolRegistry.getRevision())), [])
  return revision
}