import { extractNumber } from './transforms'
import type { ScrapeColumn, ScrapeColumnFilter, ScrapeRow } from './types'

export interface ResultQuery {
  search: string
  columnFilters: ScrapeColumnFilter[]
  sortKey?: string
  sortDir?: 'asc' | 'desc'
}

export function rowMatchesSearch(row: ScrapeRow, search: string): boolean {
  const q = search.trim().toLowerCase()
  if (!q) return true
  return Object.values(row).some((v) => (v ?? '').toLowerCase().includes(q))
}

function matchOp(value: string, filter: ScrapeColumnFilter): boolean {
  const v = value ?? ''
  const needle = filter.value ?? ''
  switch (filter.op) {
    case 'contains':
      return v.toLowerCase().includes(needle.toLowerCase())
    case 'exact':
      return v === needle
    case 'starts':
      return v.toLowerCase().startsWith(needle.toLowerCase())
    case 'ends':
      return v.toLowerCase().endsWith(needle.toLowerCase())
    case 'empty':
      return !v.trim()
    case 'notEmpty':
      return Boolean(v.trim())
    case 'gt':
    case 'lt':
    case 'gte':
    case 'lte': {
      const a = extractNumber(v)
      const b = extractNumber(needle)
      if (a === null || b === null) {
        const cmp = v.localeCompare(needle, undefined, { numeric: true, sensitivity: 'base' })
        if (filter.op === 'gt') return cmp > 0
        if (filter.op === 'lt') return cmp < 0
        if (filter.op === 'gte') return cmp >= 0
        return cmp <= 0
      }
      if (filter.op === 'gt') return a > b
      if (filter.op === 'lt') return a < b
      if (filter.op === 'gte') return a >= b
      return a <= b
    }
    default:
      return true
  }
}

export function filterRows(
  rows: ScrapeRow[],
  query: ResultQuery,
  _columns?: ScrapeColumn[],
): { rows: ScrapeRow[]; indices: number[] } {
  const indices: number[] = []
  const out: ScrapeRow[] = []
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    if (!rowMatchesSearch(row, query.search)) continue
    const ok = query.columnFilters.every((f) => matchOp(row[f.columnKey] ?? '', f))
    if (!ok) continue
    out.push(row)
    indices.push(i)
  }
  if (query.sortKey) {
    const key = query.sortKey
    const dir = query.sortDir === 'desc' ? -1 : 1
    const paired = out.map((row, j) => ({ row, index: indices[j] }))
    paired.sort((a, b) => {
      const av = a.row[key] ?? ''
      const bv = b.row[key] ?? ''
      const an = extractNumber(av)
      const bn = extractNumber(bv)
      let cmp: number
      if (an !== null && bn !== null) cmp = an - bn
      else cmp = av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' })
      return cmp * dir
    })
    return { rows: paired.map((p) => p.row), indices: paired.map((p) => p.index) }
  }
  return { rows: out, indices }
}
