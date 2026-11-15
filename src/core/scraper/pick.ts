import { cssPathFromRoot, generalizeRowSelector, relativeSelector } from './selector'
import type { ScrapeColumnAttr, ScraperPickMode, ScraperPickResult } from './types'

export function closestRow(target: Element, rowSelector?: string, root: ParentNode = document): Element | null {
  if (!rowSelector) return target.parentElement
  try {
    const rows = [...root.querySelectorAll(rowSelector)]
    return rows.find((r) => r === target || r.contains(target)) ?? rows[0] ?? target.parentElement
  } catch {
    return target.parentElement
  }
}

export function inferPickAttr(el: Element): { attr: ScrapeColumnAttr; sample: string; attributeName?: string } {
  if (el instanceof HTMLAnchorElement && el.getAttribute('href')) {
    return { attr: 'href', sample: el.href }
  }
  if (el instanceof HTMLImageElement) {
    return { attr: 'src', sample: el.currentSrc || el.src }
  }
  if (el.hasAttribute('data-src') || el.getAttribute('src')) {
    return { attr: 'src', sample: el.getAttribute('src') || el.getAttribute('data-src') || '' }
  }
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  return { attr: 'text', sample: text.slice(0, 200) }
}

export function buildPickResult(
  mode: ScraperPickMode,
  target: Element,
  rowSelectorContext?: string,
  root: ParentNode = document,
): ScraperPickResult {
  const at = Date.now()
  if (mode === 'row') {
    const { rowSelector, count } = generalizeRowSelector(target)
    return {
      mode,
      selector: rowSelector,
      rowSelector,
      matchCount: count,
      sample: (target.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
      at,
    }
  }
  if (mode === 'column') {
    const row = closestRow(target, rowSelectorContext, root)
    const rel = row instanceof Element ? relativeSelector(row, target) : cssPathFromRoot(target)
    const inferred = inferPickAttr(target)
    let matchCount = 1
    if (rowSelectorContext) {
      try {
        matchCount = root.querySelectorAll(rowSelectorContext).length
      } catch {
        matchCount = 1
      }
    }
    return {
      mode,
      selector: rel,
      rowSelector: rowSelectorContext,
      matchCount,
      sample: inferred.sample,
      attr: inferred.attr,
      attributeName: inferred.attributeName,
      at,
    }
  }
  return {
    mode: 'next',
    selector: cssPathFromRoot(target),
    sample: (target.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
    at,
  }
}
