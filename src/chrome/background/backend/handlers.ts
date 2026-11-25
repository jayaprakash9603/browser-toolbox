import { problemThrowMessage } from '@/core/backend/problem'
import { bumpOutboxAttempt, enqueueOutbox, listOutbox, removeOutbox } from '@/core/backend/outbox'
import { registerMessageHandler } from '@/core/messaging'
import type { ExtensionMessage } from '@/core/messaging/types'

import {
  applyAuthTokens,
  backendFetch,
  clearBackend,
  configureBackend,
  endSession,
  getPublicState,
  performTokenRefresh,
  runHealthCheck,
  setDisabledModules,
} from './runtime'
import { pushBackendDiagnostic } from './diagnostics'
import { normalizeBaseUrl } from './settings'
import { hasHostAccess, requestHostAccess } from '@/core/permissions/originPermissions'
import { sanitizeWorkerFetchInit } from '../worker-fetch-init'

async function readBody(response: Response): Promise<{
  status: number
  headers: Record<string, string>
  body: string
}> {
  const headers: Record<string, string> = {}
  response.headers.forEach((value, key) => {
    headers[key] = value
  })
  return { status: response.status, headers, body: await response.text() }
}

export function registerBackendHandlers(): void {
  registerMessageHandler('BACKEND_GET_STATE', async () => getPublicState())

  registerMessageHandler('BACKEND_CONFIGURE', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_CONFIGURE' }>
    return configureBackend(payload.baseUrl, payload.requestPermission !== false)
  })

  registerMessageHandler('BACKEND_CLEAR', async () => clearBackend())

  registerMessageHandler('BACKEND_RETRY', async () => {
    await runHealthCheck()
    return getPublicState()
  })

  registerMessageHandler('BACKEND_TEST_CONNECTION', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_TEST_CONNECTION' }>
    const base = normalizeBaseUrl(payload.baseUrl)
    if (!base) {
      const msg = 'Invalid backend URL'
      pushBackendDiagnostic('error', msg)
      throw new TypeError(msg)
    }
    const granted =
      (await hasHostAccess(base)) ||
      (await requestHostAccess(base))
    if (!granted) throw new TypeError('Host permission is required to test this backend.')
    const response = await fetch(
      `${base}/api/v1/meta/health`,
      sanitizeWorkerFetchInit({ method: 'GET' }),
    )
    if (!response.ok) {
      const msg = `Backend responded with ${response.status}`
      pushBackendDiagnostic('error', msg)
      throw new Error(msg)
    }
    pushBackendDiagnostic('info', `Test OK — ${base}`)
    return { ok: true, url: base }
  })

  registerMessageHandler('BACKEND_TOKEN_REFRESH', async () => performTokenRefresh())

  registerMessageHandler('BACKEND_SET_DISABLED_MODULES', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_SET_DISABLED_MODULES' }>
    await setDisabledModules(payload.modules)
    return getPublicState()
  })

  registerMessageHandler('BACKEND_LOGIN', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_LOGIN' }>
    const response = await backendFetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: payload.email,
        password: payload.password,
        remember: payload.remember ?? true,
      }),
    })
    if (!response.ok) throw new Error(problemThrowMessage(await response.text()))
    const body = (await response.json()) as Parameters<typeof applyAuthTokens>[0]
    await applyAuthTokens(body)
    return getPublicState()
  })

  registerMessageHandler('BACKEND_REGISTER', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_REGISTER' }>
    const response = await backendFetch('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: payload.email,
        password: payload.password,
        display_name: payload.displayName ?? null,
      }),
    })
    if (!response.ok) throw new Error(problemThrowMessage(await response.text()))
    return { accepted: true }
  })

  registerMessageHandler('BACKEND_LOGOUT', async () => {
    await endSession()
    return getPublicState()
  })

  registerMessageHandler('BACKEND_FORGOT_PASSWORD', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_FORGOT_PASSWORD' }>
    const response = await backendFetch('/api/v1/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: payload.email }),
    })
    if (!response.ok) throw new Error(problemThrowMessage(await response.text()))
    return { accepted: true }
  })

  registerMessageHandler('BACKEND_RESET_PASSWORD', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_RESET_PASSWORD' }>
    const response = await backendFetch('/api/v1/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: payload.token, password: payload.password }),
    })
    if (!response.ok) throw new Error(problemThrowMessage(await response.text()))
    return { accepted: true }
  })

  registerMessageHandler('BACKEND_VERIFY_EMAIL', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_VERIFY_EMAIL' }>
    const response = await backendFetch('/api/v1/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: payload.token }),
    })
    if (!response.ok) throw new Error(problemThrowMessage(await response.text()))
    return { accepted: true }
  })

  registerMessageHandler('BACKEND_REQUEST', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_REQUEST' }>
    const init: RequestInit = {
      method: payload.method ?? 'GET',
      headers: payload.headers,
    }
    if (payload.json !== undefined) {
      init.headers = { 'Content-Type': 'application/json', ...(payload.headers ?? {}) }
      init.body = JSON.stringify(payload.json)
    } else if (payload.body !== undefined) {
      init.body = payload.body
    }

    try {
      const response = await backendFetch(payload.path, init)
      const result = await readBody(response)
      if (payload.idempotencyKey && response.ok) {
        const match = (await listOutbox()).find(
          (entry) => entry.idempotencyKey === payload.idempotencyKey,
        )
        if (match) await removeOutbox(match.id)
      }
      if (!response.ok) throw new Error(result.body || `Request failed (${result.status})`)
      return result
    } catch (error) {
      if (payload.idempotencyKey) {
        await enqueueOutbox({
          idempotencyKey: payload.idempotencyKey,
          path: payload.path,
          method: payload.method ?? 'GET',
          body:
            payload.json !== undefined ? JSON.stringify(payload.json) : (payload.body ?? ''),
        })
        const queued = (await listOutbox()).find(
          (entry) => entry.idempotencyKey === payload.idempotencyKey,
        )
        if (queued) await bumpOutboxAttempt(queued.id)
      }
      throw error
    }
  })
}