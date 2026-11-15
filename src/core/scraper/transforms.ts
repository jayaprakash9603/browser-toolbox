import type { ScrapeTransform } from './types'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?/
const URL_IN_TEXT = /https?:\/\/[^\s"'<>]+/i
const EMAIL_IN_TEXT = /[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/

export function applyTransforms(value: string, transforms: ScrapeTransform[] | undefined): string {
  if (!transforms?.length) return value
  let out = value
  for (const t of transforms) {
    out = applyOne(out, t)
  }
  return out
}

function applyOne(value: string, t: ScrapeTransform): string {
  switch (t.id) {
    case 'trim':
      return value.trim()
    case 'normalizeWhitespace':
      return value.replace(/\s+/g, ' ').trim()
    case 'removeLineBreaks':
      return value.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
    case 'extractUrl': {
      const match = value.match(URL_IN_TEXT)
      return match?.[0] ?? value
    }
    case 'extractEmail': {
      const match = value.match(EMAIL_IN_TEXT)
      return match?.[0] ?? value
    }
    case 'toNumber': {
      const n = extractNumber(value)
      return n === null ? value : String(n)
    }
    case 'normalizeDate':
      return normalizeDate(value)
    case 'lower':
      return value.toLowerCase()
    case 'upper':
      return value.toUpperCase()
    case 'title':
      return value.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    case 'replace':
      if (!t.find) return value
      return value.split(t.find).join(t.replace ?? '')
    case 'prefix':
      return `${t.value ?? ''}${value}`
    case 'suffix':
      return `${value}${t.value ?? ''}`
    default:
      return value
  }
}

export function extractNumber(value: string): number | null {
  const cleaned = value.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)
  if (!cleaned) return null
  const n = Number(cleaned[0])
  return Number.isFinite(n) ? n : null
}

export function normalizeDate(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return value
  if (ISO_DATE.test(trimmed)) {
    const d = new Date(trimmed)
    if (!Number.isNaN(d.getTime())) return d.toISOString()
  }
  const parsed = Date.parse(trimmed)
  if (Number.isNaN(parsed)) return value
  return new Date(parsed).toISOString()
}

export function looksLikeUrl(value: string): boolean {
  const v = value.trim()
  if (!v) return false
  try {
    const u = new URL(v)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}
