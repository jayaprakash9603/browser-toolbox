/**
 * Phase 3 extraction helpers: label aliases, labeled-field reading, location and
 * work-arrangement separation, description cleaning, and salary/experience/date parsers.
 *
 * Everything returns `null` (or an empty list) when the page does not say so.
 * Nothing is inferred to fill a gap.
 */

import type { WorkMode } from './types'

// ---------------------------------------------------------------------------
// Label aliases (Module 5.1–5.5). Keys are normalized labels (lowercase, no colon).
// ---------------------------------------------------------------------------

export const FIELD_ALIASES = {
  title: [
    'job title', 'position', 'position title', 'role', 'role name', 'job name', 'opportunity',
    'opening', 'vacancy', 'designation', 'employment position', 'requisition title',
    'posting title', 'career opportunity',
  ],
  company: [
    'company', 'company name', 'employer', 'organization', 'hiring organization', 'employer name',
  ],
  location: [
    'location', 'job location', 'work location', 'office location', 'workplace', 'city',
    'primary location', 'work site', 'locations', 'location(s)', 'preferred location',
  ],
  workArrangement: ['location type', 'work arrangement', 'work mode', 'workplace type', 'remote location'],
  department: ['department', 'function'],
  team: ['team'],
  seniority: ['seniority', 'seniority level'],
  experience: [
    'experience', 'experience required', 'experience level', 'years of experience',
    'total experience', 'relevant experience',
  ],
  employmentType: ['employment type', 'job type', 'contract type'],
  salary: ['salary', 'salary range', 'compensation', 'pay', 'ctc'],
  postedDate: ['posted', 'posted date', 'date posted', 'posting date'],
  closingDate: ['closing date', 'apply by', 'application deadline', 'deadline', 'last date to apply'],
  jobId: ['job id', 'job number', 'posting id', 'job code'],
  requisitionId: ['requisition id', 'req id', 'req no', 'requisition number'],
  openings: ['openings', 'number of openings', 'positions available'],
  hiringManager: ['hiring manager'],
  skills: ['skills', 'required skills', 'skills required', 'key skills', 'tech stack'],
  education: ['education', 'education requirements', 'qualification'],
  certifications: ['certifications', 'certificates', 'certification'],
  benefits: ['benefits', 'perks', 'what we offer'],
} as const

export type FieldKey = keyof typeof FIELD_ALIASES

const ALIAS_TO_FIELD: ReadonlyMap<string, FieldKey> = (() => {
  const map = new Map<string, FieldKey>()
  for (const key of Object.keys(FIELD_ALIASES) as FieldKey[]) {
    for (const alias of FIELD_ALIASES[key]) map.set(alias, key)
  }
  return map
})()

export function normalizeLabel(raw: string): string {
  return raw
    .replace(/[*:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s*:$/, '')
}

export function aliasToField(label: string): FieldKey | null {
  return ALIAS_TO_FIELD.get(normalizeLabel(label)) ?? null
}

const MAX_LABELLED_VALUE = 200

function cleanValue(raw: string | null | undefined): string | null {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim()
  if (!text || text.length > MAX_LABELLED_VALUE) return null
  return text
}

/**
 * Reads label/value pairs from definition lists, table rows, and "Label: value" lines.
 * The first occurrence of each field wins.
 */
export function extractLabeledFields(doc: Document): Partial<Record<FieldKey, string>> {
  const found: Partial<Record<FieldKey, string>> = {}
  const record = (label: string, value: string | null): void => {
    const field = aliasToField(label)
    if (!field || !value || found[field]) return
    found[field] = value
  }

  // <dt>Label</dt><dd>Value</dd>
  for (const dt of Array.from(doc.querySelectorAll('dt')).slice(0, 300)) {
    const dd = dt.nextElementSibling
    if (dd?.tagName === 'DD') record(dt.textContent ?? '', cleanValue(dd.textContent))
  }

  // <tr><th>Label</th><td>Value</td></tr>
  for (const th of Array.from(doc.querySelectorAll('th')).slice(0, 300)) {
    const td = th.nextElementSibling
    if (td?.tagName === 'TD') record(th.textContent ?? '', cleanValue(td.textContent))
  }

  // <strong>Label:</strong> Value   and   <p>Label: Value</p>
  const candidates = Array.from(doc.querySelectorAll('p, li, div, span, strong, b, label, dt')).slice(0, 1500)
  for (const el of candidates) {
    if (el.children.length > 2) continue
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (!text || text.length > MAX_LABELLED_VALUE) continue

    const inline = /^([^:]{2,40}):\s*(.+)$/.exec(text)
    if (inline) {
      record(inline[1], cleanValue(inline[2]))
      continue
    }
    // Label element whose value sits in the next sibling: <strong>Location:</strong> Pune
    if (/:\s*$/.test(text) && el.tagName !== 'DL') {
      const next = el.nextSibling
      const nextText = next?.nodeType === 3 ? next.textContent : (el.nextElementSibling?.textContent ?? '')
      record(text, cleanValue(nextText))
    }
  }

  return found
}

// ---------------------------------------------------------------------------
// Work arrangement vs physical location (Module 5.3)
// ---------------------------------------------------------------------------

const WORK_MODE_WORDS: ReadonlyArray<[WorkMode, RegExp]> = [
  ['remote', /\b(remote|work from home|wfh|telecommute|distributed|anywhere)\b/i],
  ['hybrid', /\b(hybrid|flexible location|part[- ]?remote)\b/i],
  ['onsite', /\b(on[- ]?site|in[- ]?office|in[- ]?person)\b/i],
]

const ARRANGEMENT_ONLY_RE =
  /^(remote|hybrid|on[- ]?site|in[- ]?office|work from home|wfh|anywhere|distributed|flexible(?: location)?|fully remote|remote\s*\((?:anywhere|india|us|uk)\))$/i

/**
 * Splits "Remote - Bengaluru", "Bengaluru (Hybrid)", or "Remote" into a physical
 * location and a work arrangement. A pure arrangement word never becomes a location.
 */
export function splitLocationAndArrangement(raw: string | null): {
  location: string | null
  workMode: WorkMode | null
} {
  if (!raw) return { location: null, workMode: null }
  const text = raw.replace(/\s+/g, ' ').trim()
  if (!text) return { location: null, workMode: null }

  let workMode: WorkMode | null = null
  for (const [mode, re] of WORK_MODE_WORDS) {
    if (re.test(text)) {
      workMode = mode
      break
    }
  }

  if (ARRANGEMENT_ONLY_RE.test(text)) {
    return { location: null, workMode }
  }

  // Strip arrangement words that are attached to the location, e.g. "(Hybrid)", "Remote - ".
  const stripped = text
    .replace(/\(\s*(remote|hybrid|on[- ]?site|in[- ]?office|work from home|wfh)\s*\)/gi, '')
    .replace(/^\s*(remote|hybrid|on[- ]?site)\s*[-–|/,]\s*/i, '')
    .replace(/\s*[-–|/,]\s*(remote|hybrid|on[- ]?site)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()

  const location = stripped && !ARRANGEMENT_ONLY_RE.test(stripped) ? stripped : null
  return { location, workMode }
}

// ---------------------------------------------------------------------------
// Description cleaning (Module 5.4): keep headings and bullets, drop page chrome
// ---------------------------------------------------------------------------

const CHROME_SELECTOR = [
  'nav', 'header', 'footer', 'aside', 'form', 'script', 'style', 'noscript', 'template', 'svg', 'iframe',
  'button', 'input', 'select', 'textarea',
  '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]', '[role="complementary"]',
  '[role="dialog"]', '[role="alert"]', '[aria-hidden="true"]',
].join(',')

const CHROME_ATTR_RE =
  /(cookie|consent|gdpr|banner|advert|\bads?\b|sidebar|recommend|similar-?jobs|share|social|newsletter|breadcrumb|sticky-?apply)/i

const BLOCK_TAGS = new Set([
  'P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'UL', 'OL', 'TABLE', 'TR', 'BLOCKQUOTE', 'DL', 'DT', 'DD',
  'BR', 'HR', 'FIGURE',
])

const ELEMENT_NODE = 1
const TEXT_NODE = 3

function isChrome(el: Element): boolean {
  if (el.matches(CHROME_SELECTOR)) return true
  const marker = `${el.getAttribute('class') ?? ''} ${el.id ?? ''}`
  return CHROME_ATTR_RE.test(marker)
}

/**
 * Converts a description element to plain text with "## " headings and "- " bullets.
 * Repeated blocks (common when a page renders the description twice) are kept once.
 */
export function cleanJobDescription(root: Element, maxLen = 12_000): string {
  const blocks: string[] = []
  const seen = new Set<string>()
  let buffer = ''

  const push = (block: string): void => {
    const key = block.toLowerCase()
    if (!block || seen.has(key)) return
    seen.add(key)
    blocks.push(block)
  }
  const flush = (prefix = ''): void => {
    const text = buffer.replace(/\s+/g, ' ').trim()
    buffer = ''
    if (text) push(`${prefix}${text}`)
  }

  const visit = (node: Node): void => {
    if (node.nodeType === TEXT_NODE) {
      buffer += ` ${node.textContent ?? ''}`
      return
    }
    if (node.nodeType !== ELEMENT_NODE) return
    const el = node as Element
    if (el !== root && isChrome(el)) return

    const tag = el.tagName
    if (/^H[1-6]$/.test(tag)) {
      flush()
      buffer = el.textContent ?? ''
      flush('## ')
      return
    }
    if (tag === 'LI') {
      flush()
      for (const child of Array.from(el.childNodes)) visit(child)
      flush('- ')
      return
    }
    if (BLOCK_TAGS.has(tag)) {
      flush()
      for (const child of Array.from(el.childNodes)) visit(child)
      flush()
      return
    }
    for (const child of Array.from(el.childNodes)) visit(child)
  }

  visit(root)
  flush()
  return blocks.join('\n').slice(0, maxLen).trim()
}

/** Candidate containers for the description, most specific first. */
export const DESCRIPTION_ROOT_SELECTORS: readonly string[] = [
  '[data-job-description]',
  '[itemprop="description"]',
  '[class*="job-description"]',
  '[class*="jobDescription"]',
  '[id*="job-description"]',
  '[id*="jobDescription"]',
  'article',
  'main',
]

function safeQuery(doc: Document, selector: string): Element | null {
  try {
    return doc.querySelector(selector)
  } catch {
    return null
  }
}

/** Returns the cleaned description from the first candidate with meaningful content (>= minLen). */
export function findCleanDescription(doc: Document, minLen = 180): string | null {
  for (const selector of DESCRIPTION_ROOT_SELECTORS) {
    const el = safeQuery(doc, selector)
    if (!el) continue
    const text = cleanJobDescription(el)
    if (text.length >= minLen) return text
  }
  return null
}

// ---------------------------------------------------------------------------
// Parsers (5.5). Each returns null when the value cannot be read unambiguously.
// ---------------------------------------------------------------------------

export interface SalaryParts {
  min: number | null
  max: number | null
  currency: string | null
  period: 'year' | 'month' | 'hour' | null
}

const CURRENCY_SYMBOLS: ReadonlyArray<[RegExp, string]> = [
  [/₹|\bINR\b|\bLPA\b|\blakhs?\b/i, 'INR'],
  [/\$|\bUSD\b/i, 'USD'],
  [/€|\bEUR\b/i, 'EUR'],
  [/£|\bGBP\b/i, 'GBP'],
  [/\bCAD\b/i, 'CAD'],
  [/\bAUD\b/i, 'AUD'],
]

function parseAmount(token: string, isLpa: boolean): number | null {
  const numeric = Number(token.replace(/[,\s]/g, ''))
  if (!Number.isFinite(numeric) || numeric < 0) return null
  return isLpa ? Math.round(numeric * 100_000) : numeric
}

/** Parses "$120k - 150k", "₹12 LPA - 18 LPA", "£30,000 per year". Ambiguous text yields nulls. */
export function parseSalary(raw: string | null): SalaryParts {
  const empty: SalaryParts = { min: null, max: null, currency: null, period: null }
  if (!raw) return empty
  const text = raw.replace(/\s+/g, ' ').trim()
  const currency = CURRENCY_SYMBOLS.find(([re]) => re.test(text))?.[1] ?? null
  const period: SalaryParts['period'] = /\b(hour|hr)\b/i.test(text)
    ? 'hour'
    : /\b(month|mo)\b/i.test(text)
      ? 'month'
      : /\b(year|yr|annum|pa|lpa|p\.a\.)\b/i.test(text)
        ? 'year'
        : null

  const isLpa = /\bLPA\b|\blakhs?\b/i.test(text)
  const matches = [...text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*([kKmM])?/g)]
  const amounts: number[] = []
  for (const m of matches) {
    let value = parseAmount(m[1], isLpa)
    if (value === null) continue
    if (m[2]?.toLowerCase() === 'k') value *= 1000
    if (m[2]?.toLowerCase() === 'm') value *= 1_000_000
    amounts.push(value)
  }
  if (amounts.length === 0) return { ...empty, currency, period }
  const min = Math.min(...amounts.slice(0, 2))
  const max = amounts.length > 1 ? Math.max(...amounts.slice(0, 2)) : null
  return { min, max, currency, period }
}

export interface ExperienceRange {
  min: number | null
  max: number | null
}

/** Parses "3-5 years", "5+ years", "fresher". Returns null when no number or keyword is present. */
export function parseExperience(raw: string | null): ExperienceRange | null {
  if (!raw) return null
  const text = raw.toLowerCase()
  if (/\bfresher|entry[- ]?level\b/.test(text)) return { min: 0, max: 1 }
  const range = /(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(?:\+\s*)?(?:years?|yrs?)/.exec(text)
  if (range) return { min: Number(range[1]), max: Number(range[2]) }
  const plus = /(\d{1,2})\s*\+\s*(?:years?|yrs?)/.exec(text) ?? /(\d{1,2})\s*(?:years?|yrs?)\s*\+/.exec(text)
  if (plus) return { min: Number(plus[1]), max: null }
  const single = /(\d{1,2})\s*(?:years?|yrs?)/.exec(text)
  if (single) return { min: Number(single[1]), max: Number(single[1]) }
  return null
}

/** Returns YYYY-MM-DD for a readable date string or ISO timestamp, otherwise null. */
export function parseDateOnly(raw: string | null | undefined): string | null {
  if (!raw) return null
  const text = raw.trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const parsed = Date.parse(text)
  if (Number.isNaN(parsed)) return null
  // Only accept dates that include a year, so "Posted 3 days ago" stays null.
  if (!/\b\d{4}\b/.test(text)) return null
  return new Date(parsed).toISOString().slice(0, 10)
}

/** Splits "React, Node.js; AWS" into trimmed, de-duplicated items. */
export function splitList(raw: string | null, max = 30): string[] {
  if (!raw) return []
  const items = raw
    .split(/[,;•|]|\s\/\s/)
    .map((item) => item.replace(/\s+/g, ' ').trim())
    .filter((item) => item.length >= 2 && item.length <= 60)
  return [...new Set(items)].slice(0, max)
}

export function parseCount(raw: string | null): number | null {
  if (!raw) return null
  const m = /\b(\d{1,4})\b/.exec(raw)
  if (!m) return null
  const n = Number(m[1])
  return n > 0 ? n : null
}
