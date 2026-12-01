import { isGenericJobTitle } from './pageRules'
import { deriveCompanyNameFromHost, extractDomainFromUrl } from './portals'
import type { ExtractedJobData, PortalMatchResult, WorkMode } from './types'

const WORK_MODE_PATTERNS: ReadonlyArray<[WorkMode, RegExp]> = [
  ['remote', /\b(remote|work from home|wfh|telecommute|fully remote|distributed)\b/i],
  ['hybrid', /\b(hybrid|flexible location|part[- ]?remote)\b/i],
  ['onsite', /\b(on[- ]?site|in[- ]?office|in[- ]?person)\b/i],
]

const EMPLOYMENT_TYPE_RE =
  /\b(full[- ]?time|part[- ]?time|contract|contractor|internship|intern|freelance|temporary|permanent|apprenticeship)\b/i

const EXPERIENCE_RE =
  /\b(\d{1,2}\s*(?:\+|to|-|–)\s*\d{0,2}\s*(?:years?|yrs?)(?:\s+of)?(?:\s+experience)?|fresher|entry[- ]?level|senior|staff|principal)\b/i

const SALARY_RE =
  /(?:[$€£₹]|USD|EUR|GBP|INR|CAD|AUD)\s*\d[\d,.]*(?:\s*[kKlLmM]|(?:\s*(?:LPA|lakhs?|crores?)))?(?:\s*(?:-|–|to)\s*(?:[$€£₹]|USD|EUR|GBP|INR|CAD|AUD)?\s*\d[\d,.]*(?:\s*[kKlLmM]|(?:\s*(?:LPA|lakhs?|crores?)))?)?(?:\s*(?:\/|\s*per\s*)?(?:year|yr|annum|month|mo|hour|hr|LPA))?/i

const REQUISITION_RE =
  /\b(?:req(?:uisition)?|job|posting|opening|vacancy|reference)\s*(?:id|no\.?|number|#|:)\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9._-]{2,32})\b/i

const JOB_ID_URL_PATTERNS: readonly RegExp[] = [
  /\/jobs\/view\/(\d{5,})/i,
  /[?&](?:currentJobId|gh_jid|ashby_jid|jobId|job_id|jk|vjk|reqId|requisitionId)=([A-Za-z0-9._-]{3,40})/i,
  /\/jobs\/results\/(\d{6,})/i,
  /\/jobs\/([A-Za-z0-9_-]{5,36})(?:\/|$)/i,
  /\/job\/([A-Za-z0-9_-]{4,36})(?:\/|$)/i,
  /\/requisition\/([A-Za-z0-9_-]{3,36})/i,
]

interface JsonLdJob {
  title?: string
  hiringOrganization?: { name?: string; sameAs?: string } | string
  jobLocation?: unknown
  jobLocationType?: string
  employmentType?: string | string[]
  description?: string
  baseSalary?: unknown
  identifier?: { value?: string } | string
  experienceRequirements?: unknown
  url?: string
}

function cleanText(raw: string | null | undefined, maxLen = 240): string | null {
  if (!raw) return null
  const collapsed = raw.replace(/\s+/g, ' ').trim()
  if (!collapsed) return null
  return collapsed.length > maxLen ? collapsed.slice(0, maxLen).trim() : collapsed
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function inferWorkMode(text: string | null | undefined): WorkMode | null {
  if (!text) return null
  for (const [mode, regex] of WORK_MODE_PATTERNS) {
    if (regex.test(text)) return mode
  }
  return null
}

function formatJsonLdLocation(loc: unknown): string | null {
  if (!loc) return null
  if (typeof loc === 'string') return cleanText(loc, 160)
  if (Array.isArray(loc)) {
    const parts = loc.map(formatJsonLdLocation).filter((v): v is string => Boolean(v))
    return parts.length ? cleanText(parts.slice(0, 3).join(' / '), 160) : null
  }
  if (typeof loc === 'object') {
    const obj = loc as Record<string, unknown>
    if (obj.address && typeof obj.address === 'object') {
      const addr = obj.address as Record<string, unknown>
      const parts = [addr.addressLocality, addr.addressRegion, addr.addressCountry]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      if (parts.length) return cleanText(parts.join(', '), 160)
    }
    if (typeof obj.name === 'string') return cleanText(obj.name, 160)
  }
  return null
}

function formatJsonLdSalary(salary: unknown): string | null {
  if (!salary) return null
  if (typeof salary === 'string') return cleanText(salary, 80)
  if (typeof salary === 'object') {
    const obj = salary as Record<string, unknown>
    const currency = typeof obj.currency === 'string' ? obj.currency : ''
    const val = (obj.value && typeof obj.value === 'object' ? obj.value : obj) as Record<string, unknown>
    const min = val.minValue ?? val.value
    const max = val.maxValue
    const unit = typeof val.unitText === 'string' ? `/${val.unitText.toLowerCase()}` : ''
    if (min !== undefined && max !== undefined) {
      return cleanText(`${currency} ${min}-${max}${unit}`.trim(), 80)
    }
    if (min !== undefined) {
      return cleanText(`${currency} ${min}${unit}`.trim(), 80)
    }
  }
  return null
}

function findJobPostingNodes(parsed: unknown): JsonLdJob[] {
  const results: JsonLdJob[] = []
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      for (const item of node) visit(item)
      return
    }
    const obj = node as Record<string, unknown>
    const typeVal = obj['@type']
    const types = Array.isArray(typeVal) ? typeVal : typeVal ? [typeVal] : []
    if (types.some((t) => typeof t === 'string' && t.toLowerCase().includes('jobposting'))) {
      results.push(obj as unknown as JsonLdJob)
    }
    if (obj['@graph']) visit(obj['@graph'])
  }
  visit(parsed)
  return results
}

/** Number of schema.org JobPosting nodes. Two or more means a listing, not one role. */
export function countJsonLdJobPostings(doc: Document): number {
  let count = 0
  const scripts = doc.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')
  for (const script of scripts) {
    const raw = script.textContent?.trim()
    if (!raw || raw.length > 500_000) continue
    try {
      count += findJobPostingNodes(JSON.parse(raw)).length
    } catch {
      /* invalid JSON-LD block */
    }
  }
  return count
}

function extractFromJsonLd(doc: Document): Partial<ExtractedJobData> | null {
  const scripts = doc.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')
  const collected: JsonLdJob[] = []
  for (const script of scripts) {
    const raw = script.textContent?.trim()
    if (!raw || raw.length > 500_000) continue
    try {
      collected.push(...findJobPostingNodes(JSON.parse(raw)))
    } catch {
      /* invalid JSON-LD block */
    }
  }
  // A search results page often embeds one JobPosting per card. That is not "this page's job".
  if (collected.length !== 1) return null
  const first = collected[0]
  if (!first) return null
  try {
      const orgName =
        typeof first.hiringOrganization === 'string'
          ? cleanText(first.hiringOrganization, 160)
          : cleanText(first.hiringOrganization?.name, 160)
      const orgDomain =
        typeof first.hiringOrganization === 'object' && first.hiringOrganization?.sameAs
          ? extractDomainFromUrl(first.hiringOrganization.sameAs)
          : null
      const employment = Array.isArray(first.employmentType)
        ? cleanText(first.employmentType.join(', '), 80)
        : cleanText(first.employmentType, 80)
      const desc = first.description ? stripHtmlTags(first.description).slice(0, 12_000) : null
      const location = formatJsonLdLocation(first.jobLocation)
      const workMode: WorkMode | null =
        first.jobLocationType && /telecommute/i.test(first.jobLocationType)
          ? 'remote'
          : inferWorkMode(`${location ?? ''} ${first.title ?? ''} ${desc?.slice(0, 600) ?? ''}`)
      const idVal =
        typeof first.identifier === 'string'
          ? cleanText(first.identifier, 64)
          : cleanText(first.identifier?.value, 64)
      let experience: string | null = null
      if (typeof first.experienceRequirements === 'string') {
        experience = cleanText(first.experienceRequirements, 120)
      } else if (
        first.experienceRequirements &&
        typeof first.experienceRequirements === 'object' &&
        'monthsOfExperience' in first.experienceRequirements
      ) {
        const months = Number((first.experienceRequirements as { monthsOfExperience?: unknown }).monthsOfExperience)
        if (Number.isFinite(months) && months > 0) {
          experience = `${Math.round((months / 12) * 10) / 10}+ years`
        }
      }
      return {
        jobTitle: cleanText(first.title, 240),
        companyName: orgName,
        companyDomain: orgDomain,
        jobLocation: location,
        employmentType: employment,
        workMode,
        experienceRequired: experience,
        salaryRange: formatJsonLdSalary(first.baseSalary),
        jobDescription: desc,
        jobId: idVal,
        originalJobUrl: cleanText(first.url, 1000),
        sourceStrategy: 'json_ld',
      }
  } catch {
    return null
  }
}

function pickFirstText(doc: Document, selectors: readonly string[], maxLen = 240): string | null {
  for (const selector of selectors) {
    try {
      const el = doc.querySelector<HTMLElement>(selector)
      const text = cleanText(el?.textContent, maxLen)
      if (text) return text
    } catch {
      /* ignore invalid selector */
    }
  }
  return null
}

function extractPortalSpecific(doc: Document, portalId: string | null): Partial<ExtractedJobData> | null {
  if (!portalId) return null

  const configs: Record<
    string,
    { title: string[]; company: string[]; location: string[]; description: string[] }
  > = {
    linkedin: {
      title: [
        '.job-details-jobs-unified-top-card__job-title h1',
        '.job-details-jobs-unified-top-card__job-title',
        '.jobs-unified-top-card__job-title',
        'h1.top-card-layout__title',
        'h1.t-24',
      ],
      company: [
        '.job-details-jobs-unified-top-card__company-name a',
        '.job-details-jobs-unified-top-card__company-name',
        '.jobs-unified-top-card__company-name a',
        '.topcard__org-name-link',
      ],
      location: [
        '.job-details-jobs-unified-top-card__primary-description-container .tvm__text',
        '.jobs-unified-top-card__bullet',
        '.topcard__flavor--bullet',
      ],
      description: ['#job-details', '.jobs-description__content', '.description__text'],
    },
    naukri: {
      title: ['h1.styles_jd-header-title__rZwM1', 'h1.jd-header-title', '[class*="jd-header-title"]', 'h1'],
      company: ['.styles_jd-header-comp-name__MvqAI a', '.jd-header-comp-name a', '[class*="comp-name"] a'],
      location: ['.styles_jhc__location__W_pVs', '.loc', '[class*="location"]'],
      description: ['.styles_JDC__dang-inner-html__h0K4t', '.job-desc', '[class*="job-desc"]'],
    },
    indeed: {
      title: ['h1.jobsearch-JobInfoHeader-title', '[data-testid="jobsearch-JobInfoHeader-title"]', 'h1'],
      company: ['[data-testid="inlineHeader-companyName"]', '[data-company-name="true"]'],
      location: ['[data-testid="inlineHeader-companyLocation"]', '[data-testid="job-location"]'],
      description: ['#jobDescriptionText', '.jobsearch-jobDescriptionText'],
    },
    greenhouse: {
      title: ['h1.app-title', '.job__title h1', 'h1'],
      company: ['.company-name', 'meta[property="og:site_name"]'],
      location: ['.location', '.job__location'],
      description: ['#content', '.job__description'],
    },
    lever: {
      title: ['.posting-headline h2', 'h1'],
      company: ['.main-header-logo img', '.company-name'],
      location: ['.posting-categories .location', '.sort-by-time.posting-category'],
      description: ['.posting-page .content', '[data-qa="job-description"]'],
    },
    workday: {
      title: ['[data-automation-id="jobPostingHeader"]', 'h2[data-automation-id="jobTitle"]', 'h1'],
      company: ['[data-automation-id="companyName"]', '[data-automation-id="headerLogo"]'],
      location: ['[data-automation-id="locations"]', '[data-automation-id="jobPostingLocation"]'],
      description: ['[data-automation-id="jobPostingDescription"]'],
    },
    ashby: {
      title: ['h1.ashby-job-posting-heading', 'h1'],
      company: ['.ashby-job-posting-company-name'],
      location: ['[class*="location"]'],
      description: ['.ashby-job-posting-brief-description', '[class*="job-description"]'],
    },
    smartrecruiters: {
      title: ['h1.job-title', 'h1'],
      company: ['.header-logo', '[data-test="company-name"]'],
      location: ['spl-job-location', '.job-location'],
      description: ['.job-sections', '[itemprop="description"]'],
    },
    workable: {
      title: ['[data-ui="job-title"]', 'h1'],
      company: ['[data-ui="company-name"]'],
      location: ['[data-ui="job-location"]'],
      description: ['[data-ui="job-description"]'],
    },
  }

  const cfg = configs[portalId]
  if (!cfg) return null

  const jobTitle = pickFirstText(doc, cfg.title, 240)
  const companyName = pickFirstText(doc, cfg.company, 160)
  const jobLocation = pickFirstText(doc, cfg.location, 160)
  const jobDescription = pickFirstText(doc, cfg.description, 12_000)

  if (!jobTitle && !companyName && !jobDescription) return null
  return {
    jobTitle,
    companyName,
    jobLocation,
    jobDescription,
    sourceStrategy: 'portal_dom',
  }
}

function extractTitleAndCompanyFromDocumentTitle(
  docTitle: string,
  portalName: string | null,
): { title: string | null; company: string | null } {
  let clean = docTitle.trim()
  if (!clean) return { title: null, company: null }
  if (portalName) {
    clean = clean.replace(new RegExp(`\\s*[|–—-]\\s*${portalName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*$`, 'i'), '')
  }
  clean = clean.replace(/\s*[|–—-]\s*(Apply|Application|Careers?|Jobs?)$/i, '').trim()

  const atMatch = /^(.{3,100}?)\s+(?:at|@)\s+(.{2,80})$/i.exec(clean)
  if (atMatch) {
    return { title: cleanText(atMatch[1], 180), company: cleanText(atMatch[2], 120) }
  }
  const sepMatch = /^(.{3,100}?)\s*[|–—-]\s*(.{2,80})$/.exec(clean)
  if (sepMatch) {
    return { title: cleanText(sepMatch[1], 180), company: cleanText(sepMatch[2], 120) }
  }
  return { title: cleanText(clean, 180), company: null }
}

function extractJobIdFromUrl(url: string): string | null {
  for (const regex of JOB_ID_URL_PATTERNS) {
    const m = regex.exec(url)
    if (m?.[1]) return m[1]
  }
  return null
}

function extractDescriptionFallback(doc: Document): string | null {
  const candidates = [
    '[data-job-description]',
    '[itemprop="description"]',
    '[class*="job-description"]',
    '[class*="jobDescription"]',
    '[id*="job-description"]',
    '[id*="jobDescription"]',
    'article',
    'main',
  ]
  for (const selector of candidates) {
    try {
      const el = doc.querySelector<HTMLElement>(selector)
      const text = cleanText(el?.innerText || el?.textContent, 12_000)
      if (text && text.length >= 180) return text
    } catch {
      /* ignore */
    }
  }
  return null
}

export function extractJobDataBase(
  doc: Document,
  pageUrl: string,
  portal: PortalMatchResult,
): ExtractedJobData {
  const jsonLd = extractFromJsonLd(doc)
  const portalDom = extractPortalSpecific(doc, portal.portalId)

  const microTitle = pickFirstText(doc, ['[data-job-title]', '[itemprop="title"]', 'h1'], 240)
  const microCompany = pickFirstText(
    doc,
    ['[data-company]', '[itemprop="hiringOrganization"] [itemprop="name"]', '[itemprop="hiringOrganization"]'],
    160,
  )
  const microLocation = pickFirstText(
    doc,
    ['[data-job-location]', '[itemprop="jobLocation"]', '[class*="job-location"]', '[class*="jobLocation"]'],
    160,
  )
  const ogSiteName = cleanText(
    doc.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content,
    120,
  )
  const canonicalHref = cleanText(
    doc.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href,
    1000,
  )
  const docTitleParsed = extractTitleAndCompanyFromDocumentTitle(doc.title, portal.portalName)

  const jobTitle = [
    jsonLd?.jobTitle,
    portalDom?.jobTitle,
    microTitle,
    docTitleParsed.title,
  ].find((value) => value && !isGenericJobTitle(value)) ?? null

  const genericSiteNames = new Set([
    'linkedin',
    'indeed',
    'naukri',
    'glassdoor',
    'greenhouse',
    'lever',
    'workday',
    'ashby',
    'smartrecruiters',
    'workable',
    'wellfound',
    'instahyre',
    'foundit',
    'internshala',
    'jobvite',
  ])
  const usableOgSite = ogSiteName && !genericSiteNames.has(ogSiteName.toLowerCase()) ? ogSiteName : null

  const hostDomain = extractDomainFromUrl(pageUrl)
  const nonPortalHostCompany =
    !portal.isKnownPortal && hostDomain ? deriveCompanyNameFromHost(hostDomain) : null

  const companyName =
    jsonLd?.companyName ||
    portalDom?.companyName ||
    microCompany ||
    docTitleParsed.company ||
    usableOgSite ||
    nonPortalHostCompany ||
    null

  const jobLocation = jsonLd?.jobLocation || portalDom?.jobLocation || microLocation || null
  const jobDescription =
    jsonLd?.jobDescription || portalDom?.jobDescription || extractDescriptionFallback(doc) || null

  const scanText = `${jobTitle ?? ''} ${jobLocation ?? ''} ${(jobDescription ?? '').slice(0, 3500)}`
  const workMode = jsonLd?.workMode ?? inferWorkMode(scanText)
  const employmentType =
    jsonLd?.employmentType ?? cleanText(EMPLOYMENT_TYPE_RE.exec(scanText)?.[1], 48)
  const experienceRequired =
    jsonLd?.experienceRequired ?? cleanText(EXPERIENCE_RE.exec(scanText)?.[1], 80)
  const salaryRange = jsonLd?.salaryRange ?? cleanText(SALARY_RE.exec(scanText)?.[0], 80)

  const reqMatch = REQUISITION_RE.exec(scanText)
  const requisitionId = reqMatch?.[1] ?? null
  const jobId = jsonLd?.jobId ?? extractJobIdFromUrl(pageUrl) ?? requisitionId

  const sourceStrategy = jsonLd?.sourceStrategy
    ? 'json_ld'
    : portalDom?.sourceStrategy
      ? 'portal_dom'
      : microTitle || microCompany
        ? 'microdata'
        : jobTitle
          ? 'heuristic'
          : 'none'

  return {
    jobTitle,
    companyName,
    companyDomain: jsonLd?.companyDomain ?? (!portal.isKnownPortal ? hostDomain : null),
    jobLocation,
    employmentType,
    workMode,
    experienceRequired,
    salaryRange,
    jobDescription,
    jobId,
    requisitionId,
    originalJobUrl: jsonLd?.originalJobUrl ?? canonicalHref ?? portal.canonicalUrl,
    applicationUrl: pageUrl,
    canonicalUrl: portal.canonicalUrl,
    portalName: portal.portalName,
    sourceStrategy,
  }
}
