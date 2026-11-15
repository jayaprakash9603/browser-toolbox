import { rowsToDisplayRecords, type ScrapeExportOptions } from './csv'
import type { ScrapeColumn, ScrapeRow } from '../types'

function escapeTsv(value: string): string {
  return value.replace(/\t/g, ' ').replace(/\r?\n/g, ' ')
}

export function exportScrapeTsv(
  rows: ScrapeRow[],
  columns: ScrapeColumn[],
  options: ScrapeExportOptions = {},
): string {
  const records = rowsToDisplayRecords(rows, columns, options)
  if (!records.length) return ''
  const headers = Object.keys(records[0])
  const dataLines = records.map((r) => headers.map((h) => escapeTsv(r[h] ?? '')).join('\t'))
  if (options.includeHeaders === false) return dataLines.join('\n')
  return [headers.map(escapeTsv).join('\t'), ...dataLines].join('\n')
}
