import { hashString } from './id'
import { normalizeQuote } from './text'

export function fingerprintPage(title: string, body: string): string {
  const sample = `${normalizeQuote(title)}\n${normalizeQuote(body).slice(0, 2000)}`
  return hashString(sample)
}
