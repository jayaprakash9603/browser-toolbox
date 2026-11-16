import { extractRow, inferColumnsFromRows, inferColumnsFromTable } from './columns'
import type { DetectCandidate, DetectKind } from './types'
import { cssPathFromRoot, generalizeRowSelector, stableClasses } from './selector'

const SKIP_ANCESTORS = new Set(['NAV', 'HEADER', 'FOOTER', 'ASIDE', 'SCRIPT', 'STYLE', 'NOSCRIPT'])
const SKIP_CHILDREN = new Set([
  ...SKIP_ANCESTORS,
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'SVG',
  'HEAD',
  'SELECT',
  'TEMPLATE',
  'CANVAS',
  'VIDEO',
  'AUDIO',
  'IFRAME',
])

function childSignature(el: Element): string {
  const tag = el.tagName.toLowerCase()
  const cls = stableClasses(el).sort().join('.')
  return cls ? `${tag}.${cls}` : tag
}

function structureSimilarity(children: Element[]): number {
  if (children.length < 2) return 0
  const sigs = children.map((c) => {
    const inner = [...c.children].slice(0, 8).map(childSignature).join('|')
    return `${childSignature(c)}:${inner}`
  })
  const counts = new Map<string, number>()
  for (const s of sigs) counts.set(s, (counts.get(s) ?? 0) + 1)
  const dominant = Math.max(...counts.values())
  return dominant / children.length
}

function isPenaltyContainer(el: Element): boolean {
  const tag = el.tagName
  if (SKIP_ANCESTORS.has(tag)) return true
  const role = el.getAttribute('role')?.toLowerCase()
  if (role === 'navigation' || role === 'banner' || role === 'contentinfo') return true
  return false
}

function scoreContainer(container: Element, children: Element[]): number {
  if (children.length < 2) return 0
  const rect = container.getBoundingClientRect()
  const width = rect.width || (container as HTMLElement).offsetWidth || 400
  const height = rect.height || (container as HTMLElement).offsetHeight || 300
  if (width < 4 || height < 4) return 0
  const area = width * height
  const viewArea = Math.max(window.innerWidth * window.innerHeight, 1)
  const areaShare = Math.min(area / viewArea, 1)

  let textLen = 0
  let links = 0
  for (const c of children.slice(0, 20)) {
    textLen += (c.textContent ?? '').trim().length
    links += c.querySelectorAll('a[href]').length
  }
  const avgText = textLen / children.length
  const similarity = structureSimilarity(children)

  let score = children.length * 2 + similarity * 40 + areaShare * 30
  score += Math.min(avgText / 20, 15)
  score += Math.min(links, 10)

  const tag = container.tagName
  if (tag === 'TABLE' || tag === 'TBODY') score += 25
  const role = container.getAttribute('role')
  if (role === 'grid' || role === 'list' || role === 'rowgroup') score += 20

  if (isPenaltyContainer(container)) score *= 0.15
  let p: Element | null = container.parentElement
  for (let i = 0; i < 3 && p; i++) {
    if (isPenaltyContainer(p)) score *= 0.5
    p = p.parentElement
  }

  return score
}

function rowsFromTable(table: HTMLTableElement): Element[] {
  const all = [...table.querySelectorAll('tr')].filter((tr) => {
    const owner = tr.closest('table')
    if (owner && owner !== table) return false
    return Boolean(tr.querySelector('td, th'))
  })
  const data = all.filter((tr) => tr.querySelector('td'))
  return data.length >= 2 ? data : all
}

function nearbyHeading(el: Element): string | undefined {
  const labelled = el.getAttribute('aria-label')?.trim()
  if (labelled) return labelled.slice(0, 72)
  const labelledBy = el.getAttribute('aria-labelledby')
  if (labelledBy) {
    const node = el.ownerDocument?.getElementById(labelledBy)
    const text = node?.textContent?.trim()
    if (text) return text.slice(0, 72)
  }
  let prev = el.previousElementSibling
  for (let i = 0; i < 4 && prev; i++) {
    if (/^H[1-6]$/.test(prev.tagName)) {
      const text = prev.textContent?.trim()
      if (text) return text.slice(0, 72)
    }
    prev = prev.previousElementSibling
  }
  const parent = el.parentElement
  const parentHeading = parent?.querySelector(':scope > h1, :scope > h2, :scope > h3')
  const text = parentHeading?.textContent?.trim()
  return text ? text.slice(0, 72) : undefined
}

function detectKind(container: Element, rows: Element[]): DetectKind {
  const tag = container.tagName
  if (tag === 'TABLE' || tag === 'TBODY' || tag === 'THEAD') return 'table'
  const role = container.getAttribute('role')
  if (role === 'table' || role === 'grid') return 'table'
  const rowTag = rows[0]?.tagName
  if (rowTag === 'LI' || tag === 'UL' || tag === 'OL' || role === 'list') return 'list'
  return 'cards'
}

function detectName(kind: DetectKind, container: Element, rows: Element[]): string {
  if (kind === 'table') {
    const table = (container.closest('table') ?? container) as HTMLTableElement
    const caption = table.caption?.textContent?.trim()
    if (caption) return caption.slice(0, 72)
    const headers = [...table.querySelectorAll('thead th, tr:first-child th')]
      .map((th) => (th.textContent ?? '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 3)
    if (headers.length) return `Table (${headers.join(', ')})`
    return nearbyHeading(container) ?? 'HTML table'
  }
  const heading = nearbyHeading(container)
  if (heading) return heading
  if (kind === 'list') return 'Repeated list items'
  const cls = rows[0] ? stableClasses(rows[0])[0] : ''
  if (cls) return `Repeated ${cls.replace(/[-_]/g, ' ')}`
  return 'Repeated content cards'
}

interface DraftCandidate {
  rowSelector: string
  containerSelector: string
  score: number
  rowCount: number
  kind: DetectKind
  name: string
  rows: Element[]
}

function enrich(draft: DraftCandidate): DetectCandidate {
  const sampleColumns =
    draft.kind === 'table' ? inferColumnsFromTable(draft.rows) : inferColumnsFromRows(draft.rows.slice(0, 5), draft.rowSelector)
  const preview =
    draft.rows.length && sampleColumns.length
      ? draft.rows.slice(0, 3).map((el) => extractRow(el, sampleColumns.slice(0, 6)))
      : undefined
  return {
    rowSelector: draft.rowSelector,
    containerSelector: draft.containerSelector,
    score: draft.score,
    rowCount: draft.rowCount,
    sampleColumns,
    kind: draft.kind,
    name: draft.name,
    columnCount: sampleColumns.length,
    confidence: 1,
    preview,
  }
}

export function detectCandidates(root: ParentNode = document): DetectCandidate[] {
  const drafts: DraftCandidate[] = []
  const seen = new Set<string>()

  const tables = root.querySelectorAll('table')
  tables.forEach((table) => {
    const rows = rowsFromTable(table)
    if (rows.length < 2) return
    const rowSelector = cssPathFromRoot(rows[0])
    const generalized = generalizeRowSelector(rows[0])
    const sel = generalized.count >= 2 ? generalized.rowSelector : rowSelector
    const containerSelector = cssPathFromRoot(table)
    const key = `${sel}|${containerSelector}`
    if (seen.has(key)) return
    seen.add(key)
    drafts.push({
      rowSelector: sel,
      containerSelector,
      score: scoreContainer(table, rows) + 30,
      rowCount: generalized.count >= 2 ? generalized.count : rows.length,
      kind: 'table',
      name: detectName('table', table, rows),
      rows,
    })
  })

  const walk = root instanceof Document ? root.body : root
  if (!walk || !(walk instanceof Element)) {
    return finalize(drafts)
  }

  const stack: Element[] = [walk]
  while (stack.length) {
    const el = stack.pop()!
    if (el.children.length >= 2 && el.children.length <= 500) {
      const children = [...el.children].filter((c) => !SKIP_ANCESTORS.has(c.tagName))
      const bySig = new Map<string, Element[]>()
      for (const c of children) {
        const sig = childSignature(c)
        const list = bySig.get(sig) ?? []
        list.push(c)
        bySig.set(sig, list)
      }
      for (const group of bySig.values()) {
        if (group.length < 2) continue
        const score = scoreContainer(el, group)
        if (score < 8) continue
        const { rowSelector, count } = generalizeRowSelector(group[0])
        if (count < 2) continue
        const containerSelector = cssPathFromRoot(el)
        const key = `${rowSelector}|${containerSelector}`
        if (seen.has(key)) continue
        seen.add(key)
        const kind = detectKind(el, group)
        drafts.push({
          rowSelector,
          containerSelector,
          score,
          rowCount: count,
          kind,
          name: detectName(kind, el, group),
          rows: group,
        })
      }
    }
    for (const child of el.children) {
      if (!SKIP_CHILDREN.has(child.tagName)) stack.push(child)
    }
  }

  return finalize(drafts)
}

function finalize(drafts: DraftCandidate[]): DetectCandidate[] {
  const sorted = drafts.sort((a, b) => b.score - a.score).slice(0, 12)
  const max = sorted[0]?.score || 1
  return sorted.map((draft) => {
    const candidate = enrich(draft)
    return {
      ...candidate,
      confidence: Math.max(1, Math.min(99, Math.round((candidate.score / max) * 100))),
    }
  })
}

export function detectAtIndex(index: number, root: ParentNode = document): DetectCandidate | null {
  const list = detectCandidates(root)
  return list[index] ?? null
}
