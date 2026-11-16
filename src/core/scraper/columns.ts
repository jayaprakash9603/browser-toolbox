import { relativeSelector, segmentSelector } from './selector'
import { applyTransforms } from './transforms'
import type { ScrapeColumn, ScrapeColumnAttr, ScrapeRow, ScrapeTransform } from './types'

function transformsFor(col: ScrapeColumn): ScrapeTransform[] | undefined {
  const transforms = col.transforms ?? []
  if (col.dataType === 'email' && !transforms.some((t) => t.id === 'extractEmail')) {
    return [...transforms, { id: 'extractEmail' }]
  }
  return col.transforms
}

function leafText(el: Element): string {
  const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  return t
}

function pickImageSrc(img: HTMLImageElement): string {
  return img.currentSrc || img.src || img.getAttribute('data-src') || ''
}

function autoLabel(key: string, el: Element | null): string {
  if (el) {
    const aria = el.getAttribute('aria-label')
    if (aria) return aria.slice(0, 48)
    const cls = [...el.classList].find((c) => c.length > 2 && !c.startsWith('css-'))
    if (cls) return cls.replace(/[-_]/g, ' ')
  }
  const last = key.split(' > ').pop() ?? key
  const tag = last.split(/[.#[]/)[0]
  return tag || 'field'
}

interface FieldHit {
  key: string
  relativeSelector: string
  attr: ScrapeColumn['attr']
  sample: string
  element: Element | null
}

function collectFieldsInRow(row: Element): FieldHit[] {
  const hits: FieldHit[] = []
  const seen = new Set<string>()
  let visited = 0

  const walk = (node: Element) => {
    if (visited > 80) return
    visited += 1
    if (node !== row) {
      const tag = node.tagName
      if (tag === 'A' && node.hasAttribute('href')) {
        const rel = relativeSelector(row, node)
        const key = rel ? `${rel}@href` : '@href'
        if (!seen.has(key)) {
          seen.add(key)
          hits.push({
            key,
            relativeSelector: rel || 'a',
            attr: 'href',
            sample: (node as HTMLAnchorElement).href,
            element: node,
          })
        }
      }
      if (tag === 'IMG') {
        const rel = relativeSelector(row, node)
        const key = rel ? `${rel}@src` : '@src'
        const src = pickImageSrc(node as HTMLImageElement)
        if (src && !seen.has(key)) {
          seen.add(key)
          hits.push({
            key,
            relativeSelector: rel || 'img',
            attr: 'src',
            sample: src,
            element: node,
          })
        }
        const alt = node.getAttribute('alt')?.trim()
        if (alt) {
          const altKey = rel ? `${rel}@alt` : '@alt'
          if (!seen.has(altKey)) {
            seen.add(altKey)
            hits.push({
              key: altKey,
              relativeSelector: rel || 'img',
              attr: 'alt',
              sample: alt,
              element: node,
            })
          }
        }
      }
      const text = leafText(node)
      const isLeaf =
        node.children.length === 0 ||
        (text.length > 0 && [...node.children].every((c) => !leafText(c)))
      if (isLeaf && text.length > 0 && text.length < 2000) {
        const rel = relativeSelector(row, node)
        const key = rel || segmentSelector(node)
        if (!seen.has(key)) {
          seen.add(key)
          hits.push({
            key,
            relativeSelector: rel || '*',
            attr: 'text',
            sample: text.slice(0, 200),
            element: node,
          })
        }
      }
    }
    for (const child of node.children) walk(child)
  }
  walk(row)
  return hits
}

export function inferColumnsFromRows(rowElements: Element[], _rowSelector?: string): ScrapeColumn[] {
  const keyStats = new Map<string, { count: number; hit: FieldHit }>()
  for (const row of rowElements) {
    for (const hit of collectFieldsInRow(row)) {
      const prev = keyStats.get(hit.key)
      if (!prev) keyStats.set(hit.key, { count: 1, hit })
      else prev.count += 1
    }
  }
  const minFill = Math.max(1, Math.floor(rowElements.length * 0.1))
  const columns: ScrapeColumn[] = []
  let order = 0
  for (const [key, { count, hit }] of keyStats) {
    if (count < minFill) continue
    columns.push({
      key,
      label: autoLabel(key, hit.element),
      relativeSelector: hit.relativeSelector,
      attr: hit.attr,
      order: order++,
    })
  }
  return columns.slice(0, 24)
}

function headerLabel(el: Element | undefined, fallback: string): string {
  if (!el) return fallback
  const text = (el.textContent ?? '').replace(/\[[^\]]+\]/g, ' ').replace(/\s+/g, ' ').trim()
  return text.slice(0, 48) || fallback
}

export function inferColumnsFromTable(rows: Element[]): ScrapeColumn[] {
  const sample = rows.find((r) => [...r.children].some((c) => c.tagName === 'TD')) ?? rows[0]
  if (!sample) return []
  const table = sample.closest('table')
  const headRow = table?.tHead?.rows[0]
  const headerRow =
    headRow ??
    rows.find((r) => {
      const kids = [...r.children]
      return kids.filter((c) => c.tagName === 'TH').length >= 2 && !kids.some((c) => c.tagName === 'TD')
    }) ??
    table?.querySelector('tr')
  const cells = [...sample.children].filter((c) => c.tagName === 'TD' || c.tagName === 'TH')
  const headers = headerRow
    ? [...headerRow.children].filter((c) => c.tagName === 'TH' || c.tagName === 'TD')
    : []
  const columns: ScrapeColumn[] = []
  let order = 0
  cells.slice(0, 16).forEach((cell, i) => {
    const nth = i + 1
    const label = headerLabel(headers[i], `Column ${nth}`)
    columns.push({
      key: `col${nth}`,
      label,
      relativeSelector: `td:nth-child(${nth}), th:nth-child(${nth})`,
      attr: 'text',
      order: order++,
    })
    if (cell.querySelector('a[href]')) {
      columns.push({
        key: `col${nth}_url`,
        label: `${label} URL`,
        relativeSelector: `td:nth-child(${nth}) a, th:nth-child(${nth}) a`,
        attr: 'href',
        dataType: 'url',
        order: order++,
      })
    }
    if (cell.querySelector('img')) {
      columns.push({
        key: `col${nth}_img`,
        label: `${label} image`,
        relativeSelector: `td:nth-child(${nth}) img, th:nth-child(${nth}) img`,
        attr: 'src',
        dataType: 'image',
        order: order++,
      })
    }
  })
  return columns.slice(0, 24)
}

function readAttribute(el: Element, attr: ScrapeColumnAttr, attributeName?: string, base = ''): string {
  if (attr === 'href') {
    const a = el instanceof HTMLAnchorElement ? el : (el.closest('a[href]') as HTMLAnchorElement | null)
    let href = a?.href ?? el.getAttribute('href') ?? ''
    if (href.startsWith('/') && base) {
      try {
        href = new URL(href, base).href
      } catch {
        /* */
      }
    }
    return href
  }
  if (attr === 'src') {
    if (el instanceof HTMLImageElement) return pickImageSrc(el)
    const img = el.querySelector('img')
    if (img instanceof HTMLImageElement) return pickImageSrc(img)
    return el.getAttribute('src') ?? el.getAttribute('data-src') ?? ''
  }
  if (attr === 'alt') return el.getAttribute('alt') ?? el.querySelector('img')?.getAttribute('alt') ?? ''
  if (attr === 'title') return el.getAttribute('title') ?? ''
  if (attr === 'attr') {
    const name = attributeName?.trim()
    if (!name) return ''
    const raw = el.getAttribute(name) ?? ''
    if ((name === 'href' || name === 'src') && raw.startsWith('/') && base) {
      try {
        return new URL(raw, base).href
      } catch {
        return raw
      }
    }
    return raw
  }
  return leafText(el)
}

export function extractRawValue(
  row: Element,
  col: ScrapeColumn,
  baseUrl?: string,
): string {
  const base = baseUrl ?? (typeof location !== 'undefined' ? location.href : '')
  let el: Element | null = row
  if (col.relativeSelector && col.relativeSelector !== '*') {
    try {
      el = row.querySelector(col.relativeSelector)
    } catch {
      el = null
    }
  }
  if (!el) return ''
  return readAttribute(el, col.attr, col.attributeName, base)
}

export function extractRow(row: Element, columns: ScrapeColumn[], baseUrl?: string): ScrapeRow {
  const out: ScrapeRow = {}
  for (const col of columns) {
    const raw = extractRawValue(row, col, baseUrl)
    out[col.key] = applyTransforms(raw, transformsFor(col))
  }
  return out
}

export function extractRowDetailed(
  row: Element,
  columns: ScrapeColumn[],
  baseUrl?: string,
): { values: ScrapeRow; raw: ScrapeRow } {
  const values: ScrapeRow = {}
  const raw: ScrapeRow = {}
  for (const col of columns) {
    const rawValue = extractRawValue(row, col, baseUrl)
    raw[col.key] = rawValue
    values[col.key] = applyTransforms(rawValue, transformsFor(col))
  }
  return { values, raw }
}

export function extractAllRows(
  rowSelector: string,
  columns: ScrapeColumn[],
  root: ParentNode = document,
): ScrapeRow[] {
  return extractAllRowsDetailed(rowSelector, columns, root).rows
}

export function extractAllRowsDetailed(
  rowSelector: string,
  columns: ScrapeColumn[],
  root: ParentNode = document,
): { rows: ScrapeRow[]; rawRows: ScrapeRow[] } {
  const rows: ScrapeRow[] = []
  const rawRows: ScrapeRow[] = []
  let nodes: Element[]
  try {
    nodes = [...root.querySelectorAll(rowSelector)]
  } catch {
    return { rows, rawRows }
  }
  const base = typeof location !== 'undefined' ? location.href : undefined
  for (const row of nodes) {
    const detailed = extractRowDetailed(row, columns, base)
    rows.push(detailed.values)
    rawRows.push(detailed.raw)
  }
  return { rows, rawRows }
}

export function sampleColumnValue(
  rowSelector: string,
  column: ScrapeColumn,
  root: ParentNode = document,
): { count: number; sample: string } {
  let nodes: Element[]
  try {
    nodes = [...root.querySelectorAll(rowSelector)]
  } catch {
    return { count: 0, sample: '' }
  }
  const base = typeof location !== 'undefined' ? location.href : undefined
  let sample = ''
  for (const row of nodes) {
    const value = extractRawValue(row, column, base)
    if (value && !sample) sample = applyTransforms(value, transformsFor(column))
  }
  return { count: nodes.length, sample: sample || (nodes[0] ? extractRawValue(nodes[0], column, base) : '') }
}
