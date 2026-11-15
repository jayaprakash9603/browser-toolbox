import { recordsToCsv } from '@/core/engines/csv'

import type { ScrapeColumn, ScrapeRow } from '../types'

function guardFormula(value: string): string {
  if (/^[=+\-@]/.test(value)) return `'${value}`
  return value
}

export interface ScrapeExportOptions {
  includeHidden?: boolean
  includeHeaders?: boolean
}

export function rowsToDisplayRecords(
  rows: ScrapeRow[],
  columns: ScrapeColumn[],
  options: ScrapeExportOptions = {},
): Record<string, string>[] {
  const visible = (options.includeHidden ? columns : columns.filter((c) => !c.hidden)).sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0),
  )
  const keys = visible.length ? visible.map((c) => c.key) : undefined
  const labelMap = new Map(visible.map((c) => [c.key, c.label || c.key]))
  return rows.map((row) => {
    const out: Record<string, string> = {}
    const useKeys = keys ?? Object.keys(row)
    for (const key of useKeys) {
      const label = labelMap.get(key) ?? key
      out[label] = guardFormula(row[key] ?? '')
    }
    return out
  })
}

export function exportScrapeCsv(
  rows: ScrapeRow[],
  columns: ScrapeColumn[],
  options: ScrapeExportOptions = {},
): string {
  const records = rowsToDisplayRecords(rows, columns, options)
  if (!records.length) return '\uFEFF'
  const body = recordsToCsv(records)
  const normalized = body.replace(/\n/g, '\r\n')
  if (options.includeHeaders === false) {
    const lines = normalized.split('\r\n').filter((line, index, all) => !(index === all.length - 1 && line === ''))
    return `\uFEFF${lines.slice(1).join('\r\n')}`
  }
  return `\uFEFF${normalized}`
}
