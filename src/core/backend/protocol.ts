import type { AvailabilityManifest, AvailabilitySession } from '@/core/registry/availability'
import type { BackendConnectionStatus } from '@/core/registry/availability'

export const BACKEND_BROADCAST = 'BACKEND_STATE_CHANGED' as const
export const BACKEND_REALTIME_EVENT = 'BACKEND_REALTIME_EVENT' as const
export const BACKEND_STREAM_PORT = 'bt-backend-stream' as const

export interface BackendRealtimeEvent {
  event: string
  data: unknown
}

export type BackendHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface BackendAccountSnapshot {
  id: string
  email: string
  displayName: string | null
  verified: boolean
  roles: string[]
  avatarUrl: string | null
  avatarUploaded: boolean
}

export interface BackendUploadFile {
  fieldName?: string
  filename: string
  mimeType: string
  base64: string
  fields?: Record<string, string>
}

export type BackendPanelMessage =
  | {
      type: 'BACKEND_REQUEST'
      requestId: string
      path: string
      method?: BackendHttpMethod
      headers?: Record<string, string>
      body?: string
      json?: unknown
      uploadFile?: BackendUploadFile
      responseEncoding?: 'text' | 'base64'
      idempotencyKey?: string
    }
  | {
      type: 'BACKEND_STREAM_OPEN'
      streamId: string
      path: string
      method?: BackendHttpMethod
      headers?: Record<string, string>
      body?: string
      json?: unknown
    }
  | { type: 'BACKEND_STREAM_ABORT'; streamId: string }
  | { type: 'BACKEND_GET_STATE' }
  | { type: 'BACKEND_CONFIGURE'; baseUrl: string; requestPermission?: boolean }
  | { type: 'BACKEND_CLEAR' }
  | { type: 'BACKEND_RETRY' }
  | { type: 'BACKEND_TEST_CONNECTION'; baseUrl: string }
  | { type: 'BACKEND_LOGIN'; email: string; password: string; remember?: boolean }
  | { type: 'BACKEND_GOOGLE_LOGIN'; remember?: boolean }
  | { type: 'BACKEND_REGISTER'; email: string; password: string; displayName?: string }
  | { type: 'BACKEND_LOGOUT' }
  | { type: 'BACKEND_FORGOT_PASSWORD'; email: string }
  | { type: 'BACKEND_RESET_PASSWORD'; token: string; password: string }
  | { type: 'BACKEND_VERIFY_EMAIL'; token: string }
  | { type: 'BACKEND_SET_DISABLED_MODULES'; modules: string[] }
  | { type: 'BACKEND_TOKEN_REFRESH' }
  | { type: 'BACKEND_SET_ACCOUNT'; account: BackendAccountSnapshot }

export type BackendRequestMessage = Extract<BackendPanelMessage, { type: 'BACKEND_REQUEST' }>

export type BackendStreamOpenMessage = Extract<BackendPanelMessage, { type: 'BACKEND_STREAM_OPEN' }>

export interface BackendHttpResult {
  status: number
  headers: Record<string, string>
  body: string
  bodyEncoding?: 'text' | 'base64'
}

export interface BackendStreamChunk {
  streamId: string
  event?: string
  data: string
  done?: boolean
}

export interface BackendRuntimeSettings {
  baseUrl: string | null
  disabledModules: string[]
}

export type BackendDiagnosticLevel = 'info' | 'warn' | 'error'

export interface BackendDiagnosticEntry {
  at: number
  level: BackendDiagnosticLevel
  message: string
}

export interface BackendDiagnosticsSnapshot {
  lastError: string | null
  log: BackendDiagnosticEntry[]
}

export interface BackendPublicState {
  connection: BackendConnectionStatus
  wasConnected: boolean
  manifest: AvailabilityManifest | null
  configVersion: number | null
  session: AvailabilitySession | null
  account: BackendAccountSnapshot | null
  settings: BackendRuntimeSettings
  pendingOutbox: number
  diagnostics: BackendDiagnosticsSnapshot
}

export type BackendWorkerMessage =
  | { type: typeof BACKEND_BROADCAST; state: BackendPublicState }
  | { type: 'BACKEND_STREAM_CHUNK'; chunk: BackendStreamChunk }
  | { type: 'BACKEND_REQUEST_RESULT'; requestId: string; result: BackendHttpResult }
  | { type: 'BACKEND_REQUEST_ERROR'; requestId: string; error: string }

export const BACKEND_PANEL_MESSAGE_TYPES = [
  'BACKEND_REQUEST',
  'BACKEND_STREAM_OPEN',
  'BACKEND_STREAM_ABORT',
  'BACKEND_GET_STATE',
  'BACKEND_CONFIGURE',
  'BACKEND_CLEAR',
  'BACKEND_RETRY',
  'BACKEND_TEST_CONNECTION',
  'BACKEND_LOGIN',
  'BACKEND_GOOGLE_LOGIN',
  'BACKEND_REGISTER',
  'BACKEND_LOGOUT',
  'BACKEND_FORGOT_PASSWORD',
  'BACKEND_RESET_PASSWORD',
  'BACKEND_VERIFY_EMAIL',
  'BACKEND_SET_DISABLED_MODULES',
  'BACKEND_TOKEN_REFRESH',
  'BACKEND_SET_ACCOUNT',
] as const

export function isBackendPanelMessage(value: unknown): value is BackendPanelMessage {
  if (typeof value !== 'object' || value === null) return false
  const type = (value as { type?: unknown }).type
  return (
    typeof type === 'string' &&
    (BACKEND_PANEL_MESSAGE_TYPES as readonly string[]).includes(type)
  )
}