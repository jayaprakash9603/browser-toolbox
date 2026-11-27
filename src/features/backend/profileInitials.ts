import type { BackendAccountSnapshot } from '@/core/backend'

export function profileInitials(
  account: Pick<BackendAccountSnapshot, 'email' | 'displayName'>,
): string {
  const name = account.displayName?.trim()
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      const a = parts[0]?.[0] ?? ''
      const b = parts[1]?.[0] ?? ''
      return `${a}${b}`.toUpperCase()
    }
    return name.slice(0, 2).toUpperCase()
  }
  const local = account.email.split('@')[0] ?? account.email
  return local.slice(0, 2).toUpperCase()
}