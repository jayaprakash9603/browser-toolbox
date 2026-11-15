import { rowsToDisplayRecords, type ScrapeExportOptions } from './csv'
import type { ScrapeColumn, ScrapeRow } from '../types'

export function exportScrapeJson(
  rows: ScrapeRow[],
  columns: ScrapeColumn[],
  indent = 2,
  options: ScrapeExportOptions = {},
): string {
  const records = rowsToDisplayRecords(rows, columns, options)
  return JSON.stringify(records, null, indent)
}
