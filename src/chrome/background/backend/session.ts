import type { BackendAccountSnapshot } from '@/core/backend/protocol'

let accessToken: string | null = null
let accessExpiresAt = 0
let account: BackendAccountSnapshot | null = null
let refreshInFlight: Promise<boolean> | null = null

export function getAccessToken(): string | null {
  if (!accessToken) return null
  if (accessExpiresAt > 0 && accessExpiresAt <= Date.now()) return null
  return accessToken
}

export function setSession(
  token: string,
  expiresAtMs: number,
  nextAccount: BackendAccountSnapshot | null,
): void {
  accessToken = token
  accessExpiresAt = expiresAtMs
  account = nextAccount
}

export function clearSession(): void {
  accessToken = null
  accessExpiresAt = 0
  account = null
}

export function getAccount(): BackendAccountSnapshot | null {
  return account
}

/** Updates the signed-in account snapshot without rotating tokens. */
export function setAccount(next: BackendAccountSnapshot): void {
  if (!accessToken) return
  account = next
}

export function sessionValid(): boolean {
  return getAccessToken() !== null
}

export function setRefreshInFlight(task: Promise<boolean> | null): void {
  refreshInFlight = task
}

export function getRefreshInFlight(): Promise<boolean> | null {
  return refreshInFlight
}