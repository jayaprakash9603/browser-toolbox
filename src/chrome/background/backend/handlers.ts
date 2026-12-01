import { BACKEND_STREAM_PORT, parseSseStream, type BackendStreamChunk } from '@/core/backend'
import { parseBackendProblem, problemThrowMessage } from '@/core/backend/problem'
import { bumpOutboxAttempt, enqueueOutbox, listOutbox, removeOutbox } from '@/core/backend/outbox'
import { createLogger } from '@/core/logging'
import { registerMessageHandler } from '@/core/messaging'
import type { ExtensionMessage } from '@/core/messaging/types'

import { googleLogin } from './googleLogin'
import {
  applyAccountSnapshot,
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

const logger = createLogger('backend-stream')
const openStreams = new Map<string, AbortController>()

function emitStreamChunk(chunk: BackendStreamChunk): void {
  try {
    const sent = chrome.runtime.sendMessage({ type: 'BACKEND_STREAM_CHUNK', chunk })
    if (sent && typeof sent.then === 'function') void sent.catch(() => undefined)
  } catch {
    /* panel may have closed */
  }
}

function streamRequestInit(payload: {
  method?: string
  headers?: Record<string, string>
  body?: string
  json?: unknown
}): RequestInit {
  const init: RequestInit = {
    method: payload.method ?? 'GET',
    headers: { Accept: 'text/event-stream', ...(payload.headers ?? {}) },
  }
  if (payload.json !== undefined) {
    init.headers = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(payload.headers ?? {}),
    }
    init.body = JSON.stringify(payload.json)
  } else if (payload.body !== undefined) {
    init.body = payload.body
  }
  return init
}

async function pumpBackendStream(
  streamId: string,
  path: string,
  init: RequestInit,
  controller: AbortController,
  emit: (chunk: BackendStreamChunk) => void = emitStreamChunk,
): Promise<void> {
  try {
    const response = await backendFetch(path, { ...init, signal: controller.signal })
    if (!response.ok) {
      const body = await response.text()
      const parsed = parseBackendProblem(body)
      emit({
        streamId,
        event: 'error',
        data: JSON.stringify({
          message: parsed.detail || body || `Request failed (${response.status})`,
        }),
      })
      emit({ streamId, data: '', done: true })
      return
    }
    if (!response.body) {
      emit({
        streamId,
        event: 'error',
        data: JSON.stringify({ message: 'Empty stream' }),
      })
      emit({ streamId, data: '', done: true })
      return
    }
    for await (const event of parseSseStream(response.body)) {
      if (controller.signal.aborted) break
      emit({ streamId, event: event.event, data: event.data })
    }
    emit({ streamId, data: '', done: true })
  } catch (error) {
    if (controller.signal.aborted) {
      emit({ streamId, data: '', done: true })
      return
    }
    logger.warn('stream failed', streamId, error)
    emit({
      streamId,
      event: 'error',
      data: JSON.stringify({
        message: error instanceof Error ? error.message : 'Stream failed',
      }),
    })
    emit({ streamId, data: '', done: true })
  } finally {
    openStreams.delete(streamId)
  }
}

function registerBackendStreamPort(): void {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== BACKEND_STREAM_PORT) return
    const controller = new AbortController()
    let streamId = ''
    port.onDisconnect.addListener(() => {
      controller.abort()
      if (streamId) openStreams.delete(streamId)
    })
    port.onMessage.addListener((raw: unknown) => {
      if (typeof raw !== 'object' || raw === null) return
      const message = raw as {
        type?: string
        path?: string
        method?: string
        headers?: Record<string, string>
        body?: string
        json?: unknown
      }
      if (message.type !== 'open' || typeof message.path !== 'string') return
      streamId = crypto.randomUUID()
      openStreams.set(streamId, controller)
      const emit = (chunk: BackendStreamChunk) => {
        try {
          port.postMessage({ type: 'BACKEND_STREAM_CHUNK', chunk })
        } catch {
          controller.abort()
        }
      }
      void pumpBackendStream(streamId, message.path, streamRequestInit(message), controller, emit)
    })
  })
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

async function readBody(
  response: Response,
  encoding: 'text' | 'base64' = 'text',
): Promise<{
  status: number
  headers: Record<string, string>
  body: string
  bodyEncoding: 'text' | 'base64'
}> {
  const headers: Record<string, string> = {}
  response.headers.forEach((value, key) => {
    headers[key] = value
  })
  if (encoding === 'base64' && response.ok) {
    const buf = await response.arrayBuffer()
    return {
      status: response.status,
      headers,
      body: arrayBufferToBase64(buf),
      bodyEncoding: 'base64',
    }
  }
  return { status: response.status, headers, body: await response.text(), bodyEncoding: 'text' }
}

export function registerBackendHandlers(): void {
  registerBackendStreamPort()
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

  registerMessageHandler('BACKEND_SET_ACCOUNT', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_SET_ACCOUNT' }>
    return applyAccountSnapshot(payload.account)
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

  registerMessageHandler('BACKEND_GOOGLE_LOGIN', async (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_GOOGLE_LOGIN' }>
    return googleLogin(payload.remember ?? true)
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
    const baseHeaders: Record<string, string> = { ...(payload.headers ?? {}) }
    if (payload.idempotencyKey && !baseHeaders['Idempotency-Key']) {
      baseHeaders['Idempotency-Key'] = payload.idempotencyKey
    }
    const init: RequestInit = {
      method: payload.method ?? 'GET',
      headers: baseHeaders,
    }
    if (payload.uploadFile !== undefined) {
      const form = new FormData()
      const bytes = base64ToUint8Array(payload.uploadFile.base64)
      const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: payload.uploadFile.mimeType || 'application/octet-stream',
      })
      form.append(
        payload.uploadFile.fieldName || 'file',
        blob,
        payload.uploadFile.filename || 'upload.bin',
      )
      if (payload.uploadFile.fields) {
        for (const [k, v] of Object.entries(payload.uploadFile.fields)) {
          form.append(k, v)
        }
      }
      delete baseHeaders['Content-Type']
      delete baseHeaders['content-type']
      init.headers = baseHeaders
      init.body = form
    } else if (payload.json !== undefined) {
      init.headers = { 'Content-Type': 'application/json', ...baseHeaders }
      init.body = JSON.stringify(payload.json)
    } else if (payload.body !== undefined) {
      if (!baseHeaders['Content-Type'] && (payload.body.startsWith('{') || payload.body.startsWith('['))) {
        init.headers = { 'Content-Type': 'application/json', ...baseHeaders }
      }
      init.body = payload.body
    }

    try {
      const response = await backendFetch(payload.path, init)
      const result = await readBody(response, payload.responseEncoding ?? 'text')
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

  registerMessageHandler('BACKEND_STREAM_OPEN', (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_STREAM_OPEN' }>
    openStreams.get(payload.streamId)?.abort()
    const controller = new AbortController()
    openStreams.set(payload.streamId, controller)
    void pumpBackendStream(
      payload.streamId,
      payload.path,
      streamRequestInit(payload),
      controller,
    )
    return { streamId: payload.streamId }
  })

  registerMessageHandler('BACKEND_STREAM_ABORT', (message) => {
    const payload = message as Extract<ExtensionMessage, { type: 'BACKEND_STREAM_ABORT' }>
    openStreams.get(payload.streamId)?.abort()
    openStreams.delete(payload.streamId)
    return { aborted: true }
  })
}