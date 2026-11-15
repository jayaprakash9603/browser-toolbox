const NEXT_TEXT = /^(next|›|»|→|>|\u203a|\u00bb)$/i
const NEXT_PHRASE = /next\s*(page|›|»)?/i

export interface PaginationCandidate {
  selector: string
  score: number
  element: Element
}

function isDisabled(el: Element): boolean {
  if (el.hasAttribute('disabled')) return true
  if (el.getAttribute('aria-disabled') === 'true') return true
  if (el.classList.contains('disabled')) return true
  const parent = el.closest('[aria-disabled="true"], .disabled')
  return Boolean(parent && parent !== el)
}

function scoreLink(el: Element): number {
  if (isDisabled(el)) return -1
  let score = 0
  const rel = el.getAttribute('rel')
  if (rel?.toLowerCase().includes('next')) score += 100
  const aria = (el.getAttribute('aria-label') ?? el.getAttribute('title') ?? '').toLowerCase()
  if (NEXT_PHRASE.test(aria)) score += 80
  const text = (el.textContent ?? '').trim()
  if (NEXT_TEXT.test(text)) score += 70
  if (NEXT_PHRASE.test(text)) score += 60
  const cls = el.className.toString().toLowerCase()
  if (cls.includes('next')) score += 40
  if (cls.includes('pagination')) score += 10
  if (el.tagName === 'A' || el.tagName === 'BUTTON') score += 5
  return score
}

export function findPaginationCandidates(root: ParentNode = document): PaginationCandidate[] {
  const out: PaginationCandidate[] = []
  const links = root.querySelectorAll('a[href], button, [role="button"]')
  links.forEach((el) => {
    const score = scoreLink(el)
    if (score < 5) return
    try {
      const selector = uniqueSelectorFor(el)
      out.push({ selector, score, element: el })
    } catch {
      /* */
    }
  })
  return out.sort((a, b) => b.score - a.score)
}

function uniqueSelectorFor(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`
  const rel = el.getAttribute('rel')
  if (rel?.includes('next')) return 'a[rel*="next" i]'
  const path: string[] = []
  let cur: Element | null = el
  for (let depth = 0; cur && depth < 4; depth++) {
    const tag = cur.tagName.toLowerCase()
    const parent: Element | null = cur.parentElement
    if (!parent) break
    const siblings = [...parent.children].filter((c) => c.tagName === cur!.tagName)
    const idx = siblings.indexOf(cur) + 1
    path.unshift(`${tag}:nth-of-type(${idx})`)
    cur = parent
  }
  return path.join(' > ')
}

export function bestNextSelector(root: ParentNode = document): string | undefined {
  return findPaginationCandidates(root)[0]?.selector
}

const LOAD_MORE = /load\s*more|show\s*more|see\s*more|view\s*more/i

export function findLoadMoreCandidates(root: ParentNode = document): PaginationCandidate[] {
  const out: PaginationCandidate[] = []
  const links = root.querySelectorAll('a[href], button, [role="button"]')
  links.forEach((el) => {
    if (isDisabled(el)) return
    const text = `${el.getAttribute('aria-label') ?? ''} ${el.textContent ?? ''}`.trim()
    if (!LOAD_MORE.test(text)) return
    try {
      out.push({ selector: uniqueSelectorFor(el), score: 50, element: el })
    } catch {
      /* */
    }
  })
  return out.sort((a, b) => b.score - a.score)
}

export function bestLoadMoreSelector(root: ParentNode = document): string | undefined {
  return findLoadMoreCandidates(root)[0]?.selector
}

export function currentPageFromUrl(href: string): number | undefined {
  try {
    const url = new URL(href, 'https://example.invalid')
    for (const key of ['page', 'p', 'pg', 'pagenumber', 'start']) {
      const raw = url.searchParams.get(key)
      if (!raw) continue
      const n = Number(raw)
      if (Number.isFinite(n) && n >= 1) return key === 'start' ? Math.floor(n / Math.max(1, 10)) + 1 : n
    }
    const pathMatch = url.pathname.match(/\/(?:page|p)\/(\d+)/i)
    if (pathMatch) return Number(pathMatch[1])
  } catch {
    /* */
  }
  return undefined
}

export function applyUrlPattern(pattern: string, page: number): string {
  return pattern.replaceAll('{page}', String(page)).replaceAll('{offset}', String(Math.max(0, (page - 1) * 10)))
}

export function findNumberedPageLink(page: number, root: ParentNode = document): Element | null {
  const links = [...root.querySelectorAll('a[href], button, [role="button"]')]
  for (const el of links) {
    if (isDisabled(el)) continue
    const text = (el.textContent ?? '').trim()
    if (text === String(page)) return el
    const aria = el.getAttribute('aria-label') ?? ''
    if (new RegExp(`\\bpage\\s*${page}\\b`, 'i').test(aria)) return el
  }
  return null
}

export function numberedPageSelector(page: number, root: ParentNode = document): string | undefined {
  const el = findNumberedPageLink(page, root)
  if (!el) return undefined
  try {
    return uniqueSelectorFor(el)
  } catch {
    return undefined
  }
}
