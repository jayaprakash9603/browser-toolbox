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

const MAX_LOG = 80

let lastError: string | null = null
let log: BackendDiagnosticEntry[] = []

export function pushBackendDiagnostic(level: BackendDiagnosticLevel, message: string): void {
  const entry: BackendDiagnosticEntry = { at: Date.now(), level, message }
  log = [entry, ...log].slice(0, MAX_LOG)
  if (level === 'error') lastError = message
  if (level === 'info' && message.includes('Connected')) lastError = null
}

export function getBackendDiagnostics(): BackendDiagnosticsSnapshot {
  return { lastError, log: [...log] }
}

export function clearBackendDiagnostics(): void {
  lastError = null
  log = []
}

export function formatBackendFetchError(message: string, baseUrl: string | null): string {
  if (message.includes('Failed to fetch') || message.includes('NetworkError')) {
    const origin = baseUrl ?? 'the backend URL'
    return `Cannot reach ${origin}. Start the local stack (server\\start-backend-dev.bat) or check that the API is listening.`
  }
  if (message.includes('Backend is not configured')) {
    return 'Backend URL is not saved. Use Settings → Integrations → Save & connect.'
  }
  return message
}