const AUTH_EMAIL_HANDOFF_KEY = 'one-panel.auth.email'

export function stashAuthEmail(email: string): void {
  const trimmed = email.trim()
  if (!trimmed) return
  sessionStorage.setItem(AUTH_EMAIL_HANDOFF_KEY, trimmed)
}

export function peekAuthEmail(): string {
  return sessionStorage.getItem(AUTH_EMAIL_HANDOFF_KEY) ?? ''
}

export function clearAuthEmail(): void {
  sessionStorage.removeItem(AUTH_EMAIL_HANDOFF_KEY)
}
