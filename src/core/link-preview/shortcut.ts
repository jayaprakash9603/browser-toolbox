export interface ParsedShortcut {
  key: string
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
}

/** Parses strings such as `Alt+P` or `Ctrl+Shift+K`. Returns null for anything unusable. */
export function parseShortcut(spec: string): ParsedShortcut | null {
  const parts = spec
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.length === 0) return null
  const key = parts[parts.length - 1]
  if (!/^[A-Za-z0-9]$/.test(key)) return null
  const modifiers = new Set(parts.slice(0, -1).map((part) => part.toLowerCase()))
  return {
    key: key.toLowerCase(),
    ctrl: modifiers.has('ctrl'),
    alt: modifiers.has('alt'),
    shift: modifiers.has('shift'),
    meta: modifiers.has('meta'),
  }
}

export interface KeyboardEventLike {
  key: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

export function matchesShortcut(event: KeyboardEventLike, spec: string): boolean {
  const parsed = parseShortcut(spec)
  if (!parsed) return false
  return (
    event.key.toLowerCase() === parsed.key &&
    event.ctrlKey === parsed.ctrl &&
    event.altKey === parsed.alt &&
    event.shiftKey === parsed.shift &&
    event.metaKey === parsed.meta
  )
}
