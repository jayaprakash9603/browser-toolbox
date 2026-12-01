/**
 * DOM collector for `identifyPage`. Read-only and structural: it reads visible text,
 * link hrefs, control labels and JSON-LD. It never reads form values or input contents.
 */

import { companyCareerPathRegex, companyCareerSubdomainRegex, DEFAULT_PORTAL_REGISTRY } from './portalRegistry'
import { matchKnownCareerSite } from './knownCareerSites'
import { compileRuleRegex, PAGE_DETECTION_RULES } from './pageRules'
import { identifyPage, type PageIdentityInput, type PageIdentityResult } from './pageIdentity'

const JOB_HREF_RES = PAGE_DETECTION_RULES.jobLinkHrefPatterns
  .map((source) => compileRuleRegex(source))
  .filter((re): re is RegExp => re !== null)

function hrefLooksLikeJob(target: string): boolean {
  return JOB_HREF_RES.some((re) => re.test(target))
}

const ATS_HOST_RE = (() => {
  const hosts = DEFAULT_PORTAL_REGISTRY.portals
    .filter((portal) => portal.kind === 'ats' && portal.enabled)
    .flatMap((portal) => portal.hosts)
    .map((host) => host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (hosts.length === 0) return /$^/
  return new RegExp(`(?:^|\\.)(?:${hosts.join('|')})$`, 'i')
})()

const CAREER_NAV_RE =
  /\b(locations?|professions?|programs?|jobs?|teams?|students?|benefits?|culture|life at|hiring|apply|talent|open roles|careers?|internships?|graduates?|search)\b/i

const JOB_VOCAB_RE = /\b(job|jobs|keyword|keywords|role|roles|title|position|positions|requisition|job id|search)\b/i
const LOCATION_VOCAB_RE = /\b(location|locations|city|country|region|state|where|zip|postcode)\b/i
const APPLY_RE = /^(apply( now| for (this )?job| for this role)?|easy apply|apply to job|apply)$/i
const RESULT_COUNT_RE = /\b(\d[\d,]*|no)\s+(results?|jobs?|openings?|positions?|vacancies)\b/i

export interface PageIdentityDomOptions {
  /** True when the existing portal matcher recognised an ATS host. */
  atsHost: boolean
}

const HIDDEN_INLINE_RE = /display\s*:\s*none|visibility\s*:\s*(hidden|collapse)/i

/** True when the element and every ancestor are not hidden by attribute or style. */
function isVisible(el: Element): boolean {
  if (el.closest('[hidden],[aria-hidden="true"]')) return false
  const view = el.ownerDocument?.defaultView
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (!view) {
      // Detached documents (no layout engine): inline styles on the element and its ancestors.
      if (HIDDEN_INLINE_RE.test(node.getAttribute('style') || '')) return false
      continue
    }
    const style = view.getComputedStyle(node)
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false
  }
  return true
}

function text(el: Element | null | undefined, max = 200): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function labelFor(input: Element): string {
  const doc = input.ownerDocument
  const id = input.getAttribute('id')
  const fromLabel = id
    ? text(Array.from(doc.querySelectorAll('label[for]')).find((label) => label.getAttribute('for') === id))
    : ''
  return [
    input.getAttribute('placeholder') ?? '',
    input.getAttribute('aria-label') ?? '',
    input.getAttribute('name') ?? '',
    fromLabel,
  ]
    .join(' ')
    .trim()
}

function parseJobPostings(doc: Document): { count: number; titles: string[] } {
  const titles: string[] = []
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return void node.forEach(visit)
    const obj = node as Record<string, unknown>
    const type = obj['@type']
    const isPosting = Array.isArray(type) ? type.includes('JobPosting') : type === 'JobPosting'
    if (isPosting) {
      const valid =
        typeof obj.title === 'string' &&
        obj.title.trim().length > 0 &&
        obj.hiringOrganization !== undefined &&
        (typeof obj.datePosted === 'string' || typeof obj.description === 'string')
      if (valid) titles.push(String(obj.title).trim())
    }
    if (obj['@graph']) visit(obj['@graph'])
  }
  for (const script of Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).slice(0, 20)) {
    try {
      visit(JSON.parse(script.textContent || 'null'))
    } catch {
      /* invalid JSON never counts */
    }
  }
  return { count: titles.length, titles }
}

function parseUrl(url: string): URL | null {
  try {
    return new URL(url)
  } catch {
    return null
  }
}

export function collectPageIdentityInput(doc: Document, url: string, options: PageIdentityDomOptions): PageIdentityInput {
  const parsed = parseUrl(url)
  const restricted = parsed === null || !/^https?:$/.test(parsed.protocol)
  const hostname = parsed?.hostname.toLowerCase() ?? ''
  const pathname = parsed?.pathname ?? ''

  const careersPath = companyCareerPathRegex().test(pathname)
  const hostLooksCareers = companyCareerSubdomainRegex().test(hostname)
  const knownCareerSite = Boolean(matchKnownCareerSite(hostname, pathname))
  const atsHostByName = ATS_HOST_RE.test(hostname)

  // Main content: the <main> region when present, else the body. Navigation and footers are excluded.
  const main: Element = doc.querySelector('main, [role="main"]') ?? doc.body
  const inChrome = (el: Element): boolean => Boolean(el.closest('nav,header,footer,aside'))

  // Distinct visible job-detail links in the main content.
  const jobHrefs = new Set<string>()
  for (const anchor of Array.from(main.querySelectorAll('a[href]')).slice(0, 2000)) {
    if (inChrome(anchor) || !isVisible(anchor)) continue
    const raw = anchor.getAttribute('href') || ''
    const label = text(anchor, 160)
    if (label.length < 3) continue
    try {
      const resolved = new URL(raw, url)
      if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') continue
      const target = `${resolved.pathname}${resolved.search}`
      if (`${resolved.origin}${resolved.pathname}` === `${parsed?.origin ?? ''}${pathname}`) continue
      if (!hrefLooksLikeJob(target)) continue
      jobHrefs.add(resolved.href)
    } catch {
      /* unparsable href */
    }
  }

  // Search form with job vocabulary AND a location field, both visible.
  let searchFormWithJobAndLocation = false
  const searchScopes = Array.from(doc.querySelectorAll('form, [role="search"], search'))
  for (const scope of searchScopes.slice(0, 20)) {
    const fields = Array.from(scope.querySelectorAll('input:not([type="hidden"]):not([type="password"]), select, [role="combobox"]')).filter(
      (el) => isVisible(el),
    )
    const labels = fields.map((el) => labelFor(el))
    const hasJob = labels.some((label) => JOB_VOCAB_RE.test(label))
    const hasLocation = labels.some((label) => LOCATION_VOCAB_RE.test(label))
    if (hasJob && hasLocation) {
      searchFormWithJobAndLocation = true
      break
    }
  }
  // Also accept a standalone job search box with a location field (no <form> wrapper).
  if (!searchFormWithJobAndLocation) {
    const inputs = Array.from(doc.querySelectorAll('input:not([type="hidden"]):not([type="password"])')).filter((el) => isVisible(el))
    const labels = inputs.map((el) => labelFor(el))
    searchFormWithJobAndLocation =
      labels.some((label) => JOB_VOCAB_RE.test(label)) && labels.some((label) => LOCATION_VOCAB_RE.test(label))
  }

  const filterControlCount = Array.from(main.querySelectorAll('select, [role="combobox"], input[type="checkbox"]')).filter(
    (el) => isVisible(el),
  ).length

  const mainText = (main as HTMLElement).innerText ?? text(main, 6000)
  const resultCountText = RESULT_COUNT_RE.test(mainText.slice(0, 6000))

  const careerNavLinkCount = Array.from(doc.querySelectorAll('nav a[href], header a[href]')).filter(
    (a) => isVisible(a) && CAREER_NAV_RE.test(text(a, 80)),
  ).length

  const postings = parseJobPostings(doc)
  const headings = Array.from(doc.querySelectorAll('h1, h2'))
    .filter((el) => isVisible(el))
    .map((el) => text(el, 160))
    .filter(Boolean)
    .slice(0, 8)
  const visibleTitleText = `${doc.title} ${headings.join(' ')}`.toLowerCase()
  const jobPostingMatchesVisibleTitle = postings.titles.some((title) => visibleTitleText.includes(title.toLowerCase()))

  const applyControl = Array.from(doc.querySelectorAll('button, a[href], [role="button"]')).some(
    (el) => isVisible(el) && APPLY_RE.test(text(el, 40)),
  )

  const paragraphs = Array.from(main.querySelectorAll('p')).filter((p) => isVisible(p) && text(p, 400).length >= 200)
  const proseHeavy = paragraphs.length >= 4 && jobHrefs.size === 0 && !searchFormWithJobAndLocation

  return {
    url,
    restricted,
    hasCaptcha: Boolean(doc.querySelector('iframe[src*="captcha" i], .g-recaptcha, [data-sitekey]')),
    title: (doc.title || '').trim().slice(0, 300),
    headings,
    pathLooksCareers: careersPath || (hostLooksCareers && /\/search(\/|$)/i.test(pathname)),
    hostLooksCareers,
    knownCareerSite,
    atsHost: options.atsHost || atsHostByName,
    embeddedAtsFrame: Array.from(doc.querySelectorAll('iframe[src]')).some((frame) => {
      try {
        return ATS_HOST_RE.test(new URL(frame.getAttribute('src') || '', url).hostname)
      } catch {
        return false
      }
    }),
    distinctJobLinks: jobHrefs.size,
    searchFormWithJobAndLocation,
    filterControlCount,
    resultCountText,
    careerNavLinkCount,
    validJobPostingCount: postings.count,
    jobPostingMatchesVisibleTitle,
    applyControl,
    proseHeavy,
  }
}

/** One call from the content pipeline: collect, then identify. */
export function detectPageIdentity(doc: Document, url: string, options: PageIdentityDomOptions): PageIdentityResult {
  return identifyPage(collectPageIdentityInput(doc, url, options))
}
