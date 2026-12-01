import type { Row } from '@/app/pages/all-tools/ToolRow'

export type CatalogViewMode = 'az' | 'categories' | 'compact'
export type CatalogSortMode = 'az' | 'used' | 'category'

export type CatalogGroup = {
  id: string
  label: string
  kind: 'letter' | 'category'
  rows: Row[]
}

export function sortCatalogRows(rows: readonly Row[], sort: CatalogSortMode, recentIds: readonly string[]): Row[] {
  const recentRank = new Map(recentIds.map((id, index) => [id, index]))
  return [...rows].sort((a, b) => {
    if (sort === 'used') {
      const aRank = recentRank.get(a.tool.id) ?? Number.MAX_SAFE_INTEGER
      const bRank = recentRank.get(b.tool.id) ?? Number.MAX_SAFE_INTEGER
      if (aRank !== bRank) return aRank - bRank
    }
    return a.name.localeCompare(b.name)
  })
}

export function letterOf(name: string): string {
  const letter = (name.trim()[0] ?? '#').toLocaleUpperCase()
  return /[A-Z]/.test(letter) ? letter : '#'
}

export function letterSectionId(letter: string): string {
  return letter === '#' ? 'catalog-letter-other' : `catalog-letter-${letter}`
}

export function catalogLetters(rows: readonly Row[]): string[] {
  const letters = new Set<string>()
  for (const row of rows) {
    const letter = letterOf(row.name)
    if (letter !== '#') letters.add(letter)
  }
  return [...letters].sort()
}

export function groupCatalog(
  rows: readonly Row[],
  view: CatalogViewMode,
  sort: CatalogSortMode,
  recentIds: readonly string[],
  categoryOrder: readonly string[],
): CatalogGroup[] {
  const sorted = sortCatalogRows(rows, sort === 'used' ? 'used' : 'az', recentIds)
  const byCategory = view === 'categories' || sort === 'category'

  if (byCategory) {
    const buckets = new Map<string, Row[]>()
    for (const row of sorted) {
      const list = buckets.get(row.categoryId) ?? []
      list.push(row)
      buckets.set(row.categoryId, list)
    }
    const orderedIds = [
      ...categoryOrder.filter((id) => buckets.has(id)),
      ...[...buckets.keys()].filter((id) => !categoryOrder.includes(id)),
    ]
    return orderedIds.map((id) => ({
      id,
      label: buckets.get(id)![0].categoryName,
      kind: 'category' as const,
      rows: buckets.get(id)!,
    }))
  }

  const buckets = new Map<string, Row[]>()
  for (const row of sorted) {
    const letter = letterOf(row.name)
    const list = buckets.get(letter) ?? []
    list.push(row)
    buckets.set(letter, list)
  }
  return [...buckets.keys()]
    .sort((a, b) => {
      if (a === '#') return 1
      if (b === '#') return -1
      return a.localeCompare(b)
    })
    .map((letter) => ({
      id: letter,
      label: letter,
      kind: 'letter' as const,
      rows: buckets.get(letter)!,
    }))
}
