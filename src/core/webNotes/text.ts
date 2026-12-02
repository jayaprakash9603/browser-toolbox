export function clip(value: string, max = 240): string {
  const trimmed = value.replace(/\s+/g, ' ').trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max - 1).trimEnd()}…`
}

export function normalizeQuote(value: string): string {
  return value
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeForMatch(value: string): string {
  return normalizeQuote(value).toLowerCase()
}

export function surroundingContext(source: string, start: number, end: number, radius = 32): {
  prefix: string
  suffix: string
} {
  return {
    prefix: source.slice(Math.max(0, start - radius), start),
    suffix: source.slice(end, Math.min(source.length, end + radius)),
  }
}

export function relativeTime(timestamp: number, now = Date.now()): string {
  const delta = Math.max(0, now - timestamp)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (delta < 45_000) return 'Just now'
  if (delta < hour) return `${Math.round(delta / minute)} min ago`
  if (delta < day) return `${Math.round(delta / hour)} hr ago`
  if (delta < 2 * day) return 'Yesterday'
  return new Date(timestamp).toLocaleDateString()
}
