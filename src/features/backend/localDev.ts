export function isLocalBackendUrl(url: string | null | undefined): boolean {
  if (!url?.trim()) return false
  try {
    const { hostname } = new URL(url.trim())
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
  } catch {
    return false
  }
}

/** Command users run from the repo root to start Docker + API (logs in a Terminal tab). */
export const LOCAL_BACKEND_START_COMMAND = 'cd server && start-backend-dev.bat'

export function formatDiagnosticTime(at: number): string {
  try {
    return new Date(at).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return ''
  }
}