import { looksLikeEmail, looksLikeUrl } from './transforms'
import type { ScrapeColumn, ScrapeRow } from './types'

export interface QualityColumnIssue {
  key: string
  label: string
  emptyCount: number
  fillRate: number
  mixedTypes?: boolean
  invalidUrls?: number
  dateLike?: boolean
  repeatedTop?: { value: string; count: number }
}

export interface QualityReport {
  score: number
  rowCount: number
  columnCount: number
  emptyCells: number
  totalCells: number
  duplicateRows: number
  emptyColumns: QualityColumnIssue[]
  columns: QualityColumnIssue[]
  suggestions: QualitySuggestion[]
}

export type QualitySuggestionId =
  | 'removeDuplicates'
  | 'hideEmptyColumns'
  | 'normalizeWhitespace'
  | 'convertNumeric'
  | 'normalizeDates'

export interface QualitySuggestion {
  id: QualitySuggestionId
  label: string
  columnKeys?: string[]
}

function fingerprint(row: ScrapeRow, keys: string[]): string {
  return keys.map((k) => `${k}:${row[k] ?? ''}`).join('|')
}

function classify(value: string): 'empty' | 'number' | 'url' | 'email' | 'date' | 'text' {
  const v = value.trim()
  if (!v) return 'empty'
  if (looksLikeUrl(v)) return 'url'
  if (looksLikeEmail(v)) return 'email'
  if (/^-?\d+(?:[.,]\d+)?$/.test(v.replace(/,/g, ''))) return 'number'
  if (!Number.isNaN(Date.parse(v)) && /[/-]/.test(v)) return 'date'
  return 'text'
}

export function analyzeQuality(rows: ScrapeRow[], columns: ScrapeColumn[]): QualityReport {
  const visible = columns.filter((c) => !c.hidden).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const keys = visible.length ? visible.map((c) => c.key) : rows[0] ? Object.keys(rows[0]) : []
  const rowCount = rows.length
  const columnCount = keys.length
  const totalCells = Math.max(1, rowCount * Math.max(columnCount, 1))
  let emptyCells = 0
  const issues: QualityColumnIssue[] = []

  const analyzed: Array<{ key: string; label: string; attr?: ScrapeColumn['attr'] }> = visible.length
    ? visible.map((c) => ({ key: c.key, label: c.label, attr: c.attr }))
    : keys.map((key) => ({ key, label: key }))

  for (const col of analyzed) {
    const values = rows.map((r) => r[col.key] ?? '')
    const emptyCount = values.filter((v) => !v.trim()).length
    emptyCells += emptyCount
    const types = new Set(values.map(classify).filter((t) => t !== 'empty'))
    const counts = new Map<string, number>()
    for (const v of values) {
      const t = v.trim()
      if (!t) continue
      counts.set(t, (counts.get(t) ?? 0) + 1)
    }
    let repeatedTop: { value: string; count: number } | undefined
    for (const [value, count] of counts) {
      if (count >= 3 && (!repeatedTop || count > repeatedTop.count)) repeatedTop = { value, count }
    }
    let invalidUrls = 0
    if (col.key.toLowerCase().includes('url') || col.key.toLowerCase().includes('href') || col.attr === 'href') {
      invalidUrls = values.filter((v) => v.trim() && !looksLikeUrl(v)).length
    }
    issues.push({
      key: col.key,
      label: col.label,
      emptyCount,
      fillRate: rowCount ? 1 - emptyCount / rowCount : 1,
      mixedTypes: types.size > 1,
      invalidUrls: invalidUrls || undefined,
      dateLike: types.has('date'),
      repeatedTop,
    })
  }

  const seen = new Set<string>()
  let duplicateRows = 0
  for (const row of rows) {
    const fp = fingerprint(row, keys)
    if (seen.has(fp)) duplicateRows += 1
    else seen.add(fp)
  }

  const emptyColumns = issues.filter((c) => rowCount > 0 && c.emptyCount === rowCount)
  const fillScore = 100 * (1 - emptyCells / totalCells)
  const dupPenalty = rowCount ? Math.min(20, (duplicateRows / rowCount) * 40) : 0
  const score = Math.max(0, Math.min(100, Math.round(fillScore - dupPenalty)))

  const suggestions: QualitySuggestion[] = []
  if (duplicateRows > 0) {
    suggestions.push({ id: 'removeDuplicates', label: `Remove ${duplicateRows} duplicate row(s)` })
  }
  if (emptyColumns.length) {
    suggestions.push({
      id: 'hideEmptyColumns',
      label: `Hide ${emptyColumns.length} empty column(s)`,
      columnKeys: emptyColumns.map((c) => c.key),
    })
  }
  const messy = issues.filter((c) => c.fillRate < 1 && c.emptyCount < rowCount)
  if (messy.length) {
    suggestions.push({ id: 'normalizeWhitespace', label: 'Normalize whitespace in text columns' })
  }
  const numericMix = issues.filter((c) => c.mixedTypes)
  if (numericMix.length) {
    suggestions.push({
      id: 'convertNumeric',
      label: 'Convert numeric-looking columns',
      columnKeys: numericMix.map((c) => c.key),
    })
  }
  const dateCols = issues.filter((c) => c.dateLike)
  if (dateCols.length) {
    suggestions.push({
      id: 'normalizeDates',
      label: 'Normalize date columns',
      columnKeys: dateCols.map((c) => c.key),
    })
  }

  return {
    score,
    rowCount,
    columnCount,
    emptyCells,
    totalCells,
    duplicateRows,
    emptyColumns,
    columns: issues,
    suggestions,
  }
}

export function uniqueRows(rows: ScrapeRow[], columns: ScrapeColumn[]): ScrapeRow[] {
  const keys = columns.filter((c) => !c.hidden).map((c) => c.key)
  const seen = new Set<string>()
  const out: ScrapeRow[] = []
  for (const row of rows) {
    const fp = fingerprint(row, keys.length ? keys : Object.keys(row))
    if (seen.has(fp)) continue
    seen.add(fp)
    out.push(row)
  }
  return out
}
