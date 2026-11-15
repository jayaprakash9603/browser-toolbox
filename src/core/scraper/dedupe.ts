import type { ScrapeDedupeStrategy, ScrapeRow } from './types'

function rowFingerprint(row: ScrapeRow): string {
  const keys = Object.keys(row).sort()
  return keys.map((k) => `${k}:${row[k]}`).join('|')
}

function urlFingerprint(row: ScrapeRow): string {
  for (const [key, value] of Object.entries(row)) {
    if (!value) continue
    if (/url|href|link/i.test(key) || /^https?:\/\//i.test(value)) return value
  }
  return rowFingerprint(row)
}

export function dedupeRows(
  existing: ScrapeRow[],
  incoming: ScrapeRow[],
  strategy: ScrapeDedupeStrategy = 'row',
): ScrapeRow[] {
  if (strategy === 'none') return [...existing, ...incoming]
  const fp = strategy === 'url' ? urlFingerprint : rowFingerprint
  const seen = new Set(existing.map(fp))
  const out = [...existing]
  for (const row of incoming) {
    const key = fp(row)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(row)
  }
  return out
}

export function mergeRowsCapped(
  existing: ScrapeRow[],
  incoming: ScrapeRow[],
  cap: number,
  strategy: ScrapeDedupeStrategy = 'row',
): { rows: ScrapeRow[]; warning?: string } {
  const merged = dedupeRows(existing, incoming, strategy)
  if (merged.length <= cap) return { rows: merged }
  return {
    rows: merged.slice(0, cap),
    warning: `Row limit reached (${cap.toLocaleString()}). Older rows were kept.`,
  }
}
