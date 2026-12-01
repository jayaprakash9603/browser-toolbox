import {
  BACKEND_BROADCAST,
  BACKEND_REALTIME_EVENT,
  INITIAL_CONNECTION_STATE,
  countOutbox,
  listOutbox,
  mapManifestFromUnknown,
  parseCapabilityManifest,
  parseSseStream,
  removeOutbox,
  type CapabilityManifestWire,
  reduceConnection,
  type BackendAccountSnapshot,
  type BackendPublicState,
  type ConnectionEvent,
  type ConnectionReducerState,
} from '@/core/backend'
import { createLogger } from '@/core/logging'
import {
  getHostPermissionPattern,
  hasHostAccess,
  requestHostAccess,
} from '@/core/permissions/originPermissions'
import type { AvailabilityManifest, AvailabilitySession } from '@/core/registry/availability'

import { sanitizeWorkerFetchInit } from '../worker-fetch-init'
import {
  DEFAULT_BACKEND_SETTINGS,
  normalizeBaseUrl,
  readBackendSettings,
  writeBackendSettings,
  type BackendStoredSettings,
} from './settings'
import {
  clearSession,
  getAccessToken,
  getAccount,
  sessionValid,
  setAccount,
  setSession,
} from './session'
import { clearRefreshToken, readRefreshToken, storeRefreshToken } from './tokenVault'
import {
  clearBackendDiagnostics,
  formatBackendFetchError,
  getBackendDiagnostics,
  pushBackendDiagnostic,
} from './diagnostics'

const logger = createLogger('backend')
const CAPABILITIES_ALARM = 'backend-capabilities'
const ALARM_MINUTES = 5
const STREAM_PATH = '/api/v1/events/stream'

let connection: ConnectionReducerState = { ...INITIAL_CONNECTION_STATE }
let manifest: AvailabilityManifest | null = null
let configVersion: number | null = null
let settings: BackendStoredSettings = { ...DEFAULT_BACKEND_SETTINGS }
let pendingOutbox = 0
let sseAbort: AbortController | null = null

export function getPublicState(): BackendPublicState {
  const session: AvailabilitySession | null = sessionValid()
    ? { verified: getAccount()?.verified === true }
    : null
  return {
    connection: connection.status,
    wasConnected: connection.wasConnected,
    manifest,
    configVersion,
    session,
    account: getAccount(),
    settings: {
      baseUrl: settings.baseUrl,
      disabledModules: [...settings.disabledModules],
    },
    pendingOutbox,
    diagnostics: getBackendDiagnostics(),
  }
}

export async function refreshPublicCounts(): Promise<void> {
  pendingOutbox = await countOutbox().catch(() => 0)
}

function dispatch(event: ConnectionEvent): void {
  connection = reduceConnection(connection, event)
}

function broadcast(): void {
  void chrome.runtime.sendMessage({ type: BACKEND_BROADCAST, state: getPublicState() }).catch(() => undefined)
}

function apiUrl(path: string): string | null {
  if (!settings.baseUrl) return null
  const base = settings.baseUrl.replace(/\/$/, '')
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}

async function assertHost(url: string): Promise<void> {
  const pattern = getHostPermissionPattern(url)
  if (!pattern) throw new TypeError('Invalid backend URL')
  if (!(await hasHostAccess(url))) {
    throw new TypeError('Host permission was not granted for the backend URL.')
  }
}

export async function backendFetch(
  path: string,
  init: RequestInit = {},
  allowRefresh = true,
): Promise<Response> {
  const url = apiUrl(path)
  if (!url) throw new TypeError('Backend is not configured')
  await assertHost(url)
  const headers = new Headers(init.headers)
  const token = getAccessToken()
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(url, sanitizeWorkerFetchInit({ ...init, headers }))
  if (response.status === 401 && allowRefresh) {
    const refreshed = await refreshTokensOnce()
    if (refreshed) return backendFetch(path, init, false)
  }
  return response
}

async function refreshTokensOnce(): Promise<boolean> {
  const refreshToken = await readRefreshToken()
  if (!refreshToken) return false
  try {
    const response = await backendFetch(
      '/api/v1/auth/refresh',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      },
      false,
    )
    if (!response.ok) return false
    const body = (await response.json()) as {
      access_token: string
      refresh_token: string
      expires_in: number
      user?: {
        id: string
        email: string
        display_name: string | null
        verified: boolean
        roles: string[]
        avatar_url?: string | null
        avatar_uploaded?: boolean
      }
    }
    await storeRefreshToken(body.refresh_token)
    setSession(
      body.access_token,
      Date.now() + body.expires_in * 1000,
      body.user
        ? {
            id: body.user.id,
            email: body.user.email,
            displayName: body.user.display_name,
            verified: body.user.verified,
            roles: body.user.roles,
            avatarUrl: body.user.avatar_url ?? null,
            avatarUploaded: body.user.avatar_uploaded === true,
          }
        : getAccount(),
    )
    dispatch({ type: 'SESSION_VALID' })
    return true
  } catch (error) {
    logger.warn('refresh failed', error)
    return false
  }
}

export async function performTokenRefresh(): Promise<boolean> {
  return refreshTokensOnce()
}

async function fetchCapabilities(): Promise<boolean> {
  const response = await backendFetch('/api/v1/meta/capabilities')
  if (response.status === 304) return true
  if (!response.ok) return false
  const json: unknown = await response.json()
  manifest = mapManifestFromUnknown(json)
  const wire: CapabilityManifestWire | null = parseCapabilityManifest(json)
  configVersion = wire?.config_version ?? null
  return manifest !== null
}

async function fetchHealth(): Promise<{ ok: boolean; detail?: string }> {
  try {
    const response = await backendFetch('/api/v1/meta/health')
    if (!response.ok) return { ok: false, detail: `Health check HTTP ${response.status}` }
    return { ok: true }
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error)
    return { ok: false, detail: formatBackendFetchError(raw, settings.baseUrl) }
  }
}

async function fetchCapabilitiesSafe(): Promise<{ ok: boolean; detail?: string }> {
  try {
    const ok = await fetchCapabilities()
    if (!ok) return { ok: false, detail: 'Capabilities manifest missing or invalid' }
    return { ok: true }
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error)
    return { ok: false, detail: formatBackendFetchError(raw, settings.baseUrl) }
  }
}

export async function runHealthCheck(): Promise<void> {
  if (!settings.baseUrl) {
    dispatch({ type: 'CLEAR' })
    manifest = null
    configVersion = null
    broadcast()
    return
  }
  dispatch({ type: 'CONFIGURE' })
  broadcast()
  pushBackendDiagnostic('info', `Checking ${settings.baseUrl}…`)
  const [health, capabilities] = await Promise.all([fetchHealth(), fetchCapabilitiesSafe()])
  if (health.ok && capabilities.ok) {
    if (sessionValid()) {
      dispatch({ type: 'CHECK_OK', sessionValid: true })
      pushBackendDiagnostic('info', 'Connected — authenticated session')
    } else {
      dispatch({ type: 'CHECK_OK', sessionValid: false })
      pushBackendDiagnostic('info', 'Connected — sign in to use backend tools')
    }
  } else {
    dispatch({ type: 'CHECK_FAILED' })
    const parts = [health.detail, capabilities.detail].filter(Boolean)
    const summary = parts.length ? parts.join(' · ') : 'Backend health check failed'
    pushBackendDiagnostic('error', summary)
    logger.warn('health check failed', summary)
  }
  await refreshPublicCounts()
  broadcast()
}

export async function loadSettings(): Promise<BackendStoredSettings> {
  settings = await readBackendSettings()
  return settings
}

export async function configureBackend(baseUrl: string, requestPermission = true): Promise<BackendPublicState> {
  const normalized = normalizeBaseUrl(baseUrl)
  if (!normalized) throw new TypeError('Enter a valid http(s) backend URL')
  if (requestPermission) {
    const granted = await requestHostAccess(normalized)
    if (!granted) throw new TypeError('Host permission is required to reach your backend.')
  } else {
    await assertHost(normalized)
  }
  settings = { ...(await readBackendSettings()), baseUrl: normalized }
  await writeBackendSettings({ baseUrl: normalized })
  pushBackendDiagnostic('info', `Saved backend URL ${normalized}`)
  await runHealthCheck()
  await restartSse()
  return getPublicState()
}

export async function clearBackend(): Promise<BackendPublicState> {
  settings = { ...(await readBackendSettings()), baseUrl: null, disabledModules: [] }
  await writeBackendSettings(settings)
  clearSession()
  await clearRefreshToken()
  manifest = null
  configVersion = null
  dispatch({ type: 'CLEAR' })
  stopSse()
  clearBackendDiagnostics()
  await refreshPublicCounts()
  broadcast()
  return getPublicState()
}

export function applyAccountSnapshot(next: BackendAccountSnapshot): BackendPublicState {
  if (!sessionValid()) {
    throw new Error('Not signed in.')
  }
  setAccount(next)
  broadcast()
  return getPublicState()
}

export async function applyAuthTokens(body: {
  access_token: string
  refresh_token: string
  expires_in: number
  user: {
    id: string
    email: string
    display_name: string | null
    verified: boolean
    roles: string[]
    avatar_url?: string | null
    avatar_uploaded?: boolean
  }
}): Promise<void> {
  await storeRefreshToken(body.refresh_token)
  setSession(body.access_token, Date.now() + body.expires_in * 1000, {
    id: body.user.id,
    email: body.user.email,
    displayName: body.user.display_name,
    verified: body.user.verified,
    roles: body.user.roles,
    avatarUrl: body.user.avatar_url ?? null,
    avatarUploaded: body.user.avatar_uploaded === true,
  })
  dispatch({ type: 'SESSION_VALID' })
  broadcast()
  await runHealthCheck()
}

export async function endSession(): Promise<void> {
  const refresh = await readRefreshToken()
  if (refresh) {
    try {
      await backendFetch(
        '/api/v1/auth/logout',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refresh }),
        },
        false,
      )
    } catch {
      /* ignore */
    }
  }
  clearSession()
  await clearRefreshToken()
  dispatch({ type: 'SESSION_ENDED' })
  await runHealthCheck()
}

export async function setDisabledModules(modules: string[]): Promise<void> {
  settings = { ...(await readBackendSettings()), disabledModules: [...modules] }
  await writeBackendSettings({ disabledModules: modules })
  broadcast()
}

function stopSse(): void {
  sseAbort?.abort()
  sseAbort = null
}

async function restartSse(): Promise<void> {
  stopSse()
  const url = apiUrl(STREAM_PATH)
  if (!url) return
  const hasAccess = await hasHostAccess(url)
  if (!hasAccess) return
  const controller = new AbortController()
  sseAbort = controller
  try {
    const response = await backendFetch(STREAM_PATH, {
      headers: { Accept: 'text/event-stream' },
      signal: controller.signal,
    })
    if (!response.ok || !response.body) return
    for await (const event of parseSseStream(response.body)) {
      if (event.event === 'capabilities.changed' || event.event === 'flags.changed') {
        await runHealthCheck()
      }
      let parsedData: unknown = event.data
      if (event.data) {
        try {
          parsedData = JSON.parse(event.data)
        } catch {
          /* raw text payload */
        }
      }
      void chrome.runtime
        .sendMessage({
          type: BACKEND_REALTIME_EVENT,
          event: event.event ?? 'message',
          data: parsedData,
        })
        .catch(() => undefined)
    }
  } catch (error) {
    if (!controller.signal.aborted) logger.warn('sse disconnected', error)
  }
}

export async function flushPendingOutbox(): Promise<number> {
  if (connection.status !== 'authenticated') return 0
  const entries = await listOutbox().catch(() => [])
  let flushed = 0
  for (const entry of entries) {
    try {
      const res = await backendFetch(entry.path, {
        method: entry.method,
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': entry.idempotencyKey,
        },
        body: entry.body || undefined,
      })
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
        await removeOutbox(entry.id)
        flushed += 1
      } else {
        break
      }
    } catch {
      break
    }
  }
  if (flushed > 0) {
    await refreshPublicCounts()
    broadcast()
  }
  return flushed
}

export function registerBackendAlarms(): void {
  void chrome.alarms.create(CAPABILITIES_ALARM, { periodInMinutes: ALARM_MINUTES })
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== CAPABILITIES_ALARM) return
    if (!settings.baseUrl) return
    void runHealthCheck().then(() => flushPendingOutbox())
  })
}

export async function bootstrapBackend(): Promise<void> {
  await loadSettings()
  await refreshPublicCounts()
  if (settings.baseUrl) {
    dispatch({ type: 'CONFIGURE' })
    const storedRefresh = await readRefreshToken()
    if (storedRefresh) {
      await refreshTokensOnce()
    }
    await runHealthCheck()
    void restartSse()
  }
  broadcast()
}