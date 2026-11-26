import type { PortalMatchResult, PortalPattern } from './types'

export const BUILTIN_PORTAL_PATTERNS: readonly PortalPattern[] = [
  // Major job boards (global + India)
  { id: 'linkedin', name: 'LinkedIn', hostPattern: '(^|\\.)linkedin\\.com$', pathPattern: '^/jobs(/|$)|/jobs/view|/jobs/collections|/jobs/search', ats: false },
  { id: 'naukri', name: 'Naukri', hostPattern: '(^|\\.)naukri\\.com$', ats: false },
  { id: 'indeed', name: 'Indeed', hostPattern: '(^|\\.)indeed\\.[a-z.]+$', ats: false },
  { id: 'foundit', name: 'Foundit', hostPattern: '(^|\\.)(foundit\\.in|monsterindia\\.com)$', ats: false },
  { id: 'instahyre', name: 'Instahyre', hostPattern: '(^|\\.)instahyre\\.com$', ats: false },
  { id: 'wellfound', name: 'Wellfound', hostPattern: '(^|\\.)(wellfound\\.com|angel\\.co)$', pathPattern: '/jobs|/role|/company/.+/jobs', ats: false },
  { id: 'glassdoor', name: 'Glassdoor', hostPattern: '(^|\\.)glassdoor\\.[a-z.]+$', pathPattern: '/job|/Job|/partner/jobListing|/apply', ats: false },
  { id: 'hirist', name: 'Hirist', hostPattern: '(^|\\.)hirist\\.(tech|com)$', ats: false },
  { id: 'cutshort', name: 'Cutshort', hostPattern: '(^|\\.)cutshort\\.io$', ats: false },
  { id: 'iimjobs', name: 'IIMJobs', hostPattern: '(^|\\.)iimjobs\\.com$', ats: false },
  { id: 'internshala', name: 'Internshala', hostPattern: '(^|\\.)internshala\\.com$', pathPattern: '/internship|/job|/application', ats: false },
  { id: 'shine', name: 'Shine', hostPattern: '(^|\\.)shine\\.com$', pathPattern: '/jobs', ats: false },
  { id: 'timesjobs', name: 'TimesJobs', hostPattern: '(^|\\.)timesjobs\\.com$', ats: false },
  { id: 'monster', name: 'Monster', hostPattern: '(^|\\.)monster\\.[a-z.]+$', ats: false },
  { id: 'ziprecruiter', name: 'ZipRecruiter', hostPattern: '(^|\\.)ziprecruiter\\.[a-z.]+$', ats: false },
  { id: 'dice', name: 'Dice', hostPattern: '(^|\\.)dice\\.com$', ats: false },
  { id: 'simplyhired', name: 'SimplyHired', hostPattern: '(^|\\.)simplyhired\\.[a-z.]+$', ats: false },
  { id: 'adzuna', name: 'Adzuna', hostPattern: '(^|\\.)adzuna\\.[a-z.]+$', ats: false },
  { id: 'otta', name: 'Welcome to the Jungle', hostPattern: '(^|\\.)(otta\\.com|welcometothejungle\\.com)$', ats: false },
  { id: 'yc_jobs', name: 'Work at a Startup', hostPattern: '(^|\\.)(workatastartup\\.com|ycombinator\\.com)$', pathPattern: '/jobs|/companies/.+/jobs', ats: false },
  { id: 'builtin', name: 'Built In', hostPattern: '(^|\\.)builtin\\.com$', pathPattern: '/job', ats: false },
  { id: 'remoteok', name: 'Remote OK', hostPattern: '(^|\\.)remoteok\\.com$', ats: false },
  { id: 'weworkremotely', name: 'We Work Remotely', hostPattern: '(^|\\.)weworkremotely\\.com$', ats: false },
  { id: 'flexjobs', name: 'FlexJobs', hostPattern: '(^|\\.)flexjobs\\.com$', ats: false },
  { id: 'hired', name: 'Hired', hostPattern: '(^|\\.)hired\\.com$', ats: false },
  { id: 'turing', name: 'Turing', hostPattern: '(^|\\.)turing\\.com$', pathPattern: '/jobs', ats: false },
  { id: 'arc_dev', name: 'Arc', hostPattern: '(^|\\.)arc\\.dev$', pathPattern: '/remote-jobs', ats: false },

  // Enterprise & startup ATS platforms
  { id: 'workday', name: 'Workday', hostPattern: '(^|\\.)(myworkdayjobs\\.com|myworkdaysite\\.com|workday\\.com)$', ats: true },
  { id: 'greenhouse', name: 'Greenhouse', hostPattern: '(^|\\.)(greenhouse\\.io|boards\\.greenhouse\\.io|job-boards\\.greenhouse\\.io)$', ats: true },
  { id: 'lever', name: 'Lever', hostPattern: '(^|\\.)lever\\.co$', ats: true },
  { id: 'ashby', name: 'Ashby', hostPattern: '(^|\\.)ashbyhq\\.com$', ats: true },
  { id: 'smartrecruiters', name: 'SmartRecruiters', hostPattern: '(^|\\.)smartrecruiters\\.com$', ats: true },
  { id: 'icims', name: 'iCIMS', hostPattern: '(^|\\.)icims\\.com$', ats: true },
  { id: 'taleo', name: 'Taleo', hostPattern: '(^|\\.)taleo\\.net$', ats: true },
  { id: 'successfactors', name: 'SAP SuccessFactors', hostPattern: '(^|\\.)(successfactors\\.com|successfactors\\.eu|sapsf\\.com|sapsf\\.eu)$', ats: true },
  { id: 'oraclecloud', name: 'Oracle Cloud HCM', hostPattern: '(^|\\.)oraclecloud\\.com$', pathPattern: '/hcmUI|/candidateExperience|/sites/.+/job', ats: true },
  { id: 'jobvite', name: 'Jobvite', hostPattern: '(^|\\.)jobvite\\.com$', ats: true },
  { id: 'workable', name: 'Workable', hostPattern: '(^|\\.)workable\\.com$', ats: true },
  { id: 'recruitee', name: 'Recruitee', hostPattern: '(^|\\.)recruitee\\.com$', ats: true },
  { id: 'bamboohr', name: 'BambooHR', hostPattern: '(^|\\.)bamboohr\\.com$', pathPattern: '/careers|/jobs', ats: true },
  { id: 'freshteam', name: 'Freshteam', hostPattern: '(^|\\.)freshteam\\.com$', ats: true },
  { id: 'rippling', name: 'Rippling ATS', hostPattern: '(^|\\.)ats\\.rippling\\.com$', ats: true },
  { id: 'pinpoint', name: 'Pinpoint', hostPattern: '(^|\\.)pinpointhq\\.com$', ats: true },
  { id: 'breezy', name: 'Breezy HR', hostPattern: '(^|\\.)breezy\\.hr$', ats: true },
  { id: 'jazzhr', name: 'JazzHR', hostPattern: '(^|\\.)applytojob\\.com$', ats: true },
  { id: 'paylocity', name: 'Paylocity', hostPattern: '(^|\\.)recruiting\\.paylocity\\.com$', ats: true },
  { id: 'ukg', name: 'UKG / UltiPro', hostPattern: '(^|\\.)(ultipro\\.com|ukg\\.net|recruiting\\.ultipro\\.com)$', ats: true },
  { id: 'dayforce', name: 'Dayforce', hostPattern: '(^|\\.)dayforcehcm\\.com$', ats: true },
  { id: 'brassring', name: 'BrassRing', hostPattern: '(^|\\.)brassring\\.com$', ats: true },
  { id: 'avature', name: 'Avature', hostPattern: '(^|\\.)avature\\.net$', ats: true },
  { id: 'phenom', name: 'Phenom', hostPattern: '(^|\\.)phenompeople\\.com$', ats: true },
  { id: 'eightfold', name: 'Eightfold', hostPattern: '(^|\\.)eightfold\\.ai$', ats: true },
  { id: 'dover', name: 'Dover', hostPattern: '(^|\\.)app\\.dover\\.com$', pathPattern: '/apply', ats: true },
  { id: 'gem', name: 'Gem', hostPattern: '(^|\\.)jobs\\.gem\\.com$', ats: true },
  { id: 'teamtailor', name: 'Teamtailor', hostPattern: '(^|\\.)teamtailor\\.com$', ats: true },
  { id: 'personio', name: 'Personio', hostPattern: '(^|\\.)jobs\\.personio\\.(de|com)$', ats: true },
  { id: 'zohorecruit', name: 'Zoho Recruit', hostPattern: '(^|\\.)zohorecruit\\.[a-z.]+$', ats: true },
  { id: 'keka', name: 'Keka Hire', hostPattern: '(^|\\.)keka\\.com$', pathPattern: '/careers', ats: true },
  { id: 'darwinbox', name: 'Darwinbox', hostPattern: '(^|\\.)darwinbox\\.(in|com)$', pathPattern: '/careers|/ms/candidate', ats: true },
]

const CAREER_SUBDOMAIN_RE = /^(careers|career|jobs|job|apply|talent|recruiting|recruitment|hiring|join|opportunities)\./i

const CAREER_PATH_RE =
  /\/(careers?|jobs?|job-openings?|open-positions?|open-roles?|recruitment|opportunities|vacancies|positions?|requisitions?|join-us|work-with-us|hiring|apply|candidate|talent)(\/|$|[?#])/i

const JOB_QUERY_KEYS = new Set([
  'gh_jid',
  'ashby_jid',
  'lever-source',
  'jobid',
  'job_id',
  'currentjobid',
  'reqid',
  'req_id',
  'requisitionid',
  'openingid',
  'vacancyid',
  'jk',
  'vjk',
  'jid',
])

const TRACKING_QUERY_PREFIXES = ['utm_', 'fbclid', 'gclid', 'mc_', 'hs_', 'trk', 'refid', 'ebp', 'ref_src', 'lipi', 'lici']

const TRACKING_QUERY_EXACT = new Set([
  'ref',
  'source',
  'src',
  'campaign',
  'medium',
  'referer',
  'referrer',
  'trackingid',
  'trk',
  'trkinfo',
  'ebp',
  'gh_src',
  'lever-source',
  'lever-origin',
  'iis',
  'iisn',
])

const EMBEDDED_ATS_HOST_RE =
  /(greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com|icims\.com|jobvite\.com|workable\.com|recruitee\.com|bamboohr\.com|freshteam\.com|breezy\.hr|applytojob\.com|pinpointhq\.com|dover\.com|teamtailor\.com|zohorecruit\.|darwinbox\.)/i

function safeRegex(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern, 'i')
  } catch {
    return null
  }
}

export function isDomainBlocked(url: string, blockedDomains: readonly string[]): boolean {
  if (!blockedDomains.length) return false
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return false
  }
  return blockedDomains.some((entry) => {
    const clean = entry.trim().toLowerCase().replace(/^www\./, '')
    if (!clean) return false
    return host === clean || host.endsWith(`.${clean}`)
  })
}

export function canonicalizeJobUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    parsed.hash = ''
    const kept: Array<[string, string]> = []
    parsed.searchParams.forEach((value, key) => {
      const lower = key.toLowerCase()
      if (TRACKING_QUERY_EXACT.has(lower)) return
      if (TRACKING_QUERY_PREFIXES.some((prefix) => lower.startsWith(prefix))) return
      kept.push([key, value])
    })
    kept.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
    parsed.search = ''
    for (const [k, v] of kept) parsed.searchParams.append(k, v)
    parsed.hostname = parsed.hostname.toLowerCase()
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1)
    }
    return parsed.toString()
  } catch {
    return rawUrl.trim()
  }
}

export function detectEmbeddedAtsFrame(doc?: Document | null): string | null {
  if (!doc) return null
  const iframes = doc.querySelectorAll<HTMLIFrameElement>('iframe[src], iframe[data-src]')
  for (const frame of iframes) {
    const src = frame.getAttribute('src') || frame.getAttribute('data-src') || ''
    const match = EMBEDDED_ATS_HOST_RE.exec(src)
    if (match) return match[1].toLowerCase()
  }
  return null
}

export function matchJobPortal(
  rawUrl: string,
  customPatterns: readonly PortalPattern[] = [],
  doc?: Document | null,
): PortalMatchResult {
  const canonicalUrl = canonicalizeJobUrl(rawUrl)
  const embeddedAtsFrame = detectEmbeddedAtsFrame(doc)

  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return {
      matched: false,
      portalId: null,
      portalName: null,
      isKnownPortal: false,
      isAts: false,
      isCareerPath: false,
      hasJobQueryHint: false,
      embeddedAtsFrame,
      canonicalUrl,
      score: 0,
    }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      matched: false,
      portalId: null,
      portalName: null,
      isKnownPortal: false,
      isAts: false,
      isCareerPath: false,
      hasJobQueryHint: false,
      embeddedAtsFrame: null,
      canonicalUrl,
      score: 0,
    }
  }

  const host = parsed.hostname.toLowerCase()
  const pathWithHash = `${parsed.pathname}${parsed.hash}`
  const allPatterns = [...customPatterns.filter((p) => p.enabled !== false), ...BUILTIN_PORTAL_PATTERNS]

  let hasJobQueryHint = false
  parsed.searchParams.forEach((_val, key) => {
    if (JOB_QUERY_KEYS.has(key.toLowerCase())) hasJobQueryHint = true
  })

  for (const pattern of allPatterns) {
    const hostRe = safeRegex(pattern.hostPattern)
    if (!hostRe || !hostRe.test(host)) continue
    if (pattern.pathPattern) {
      const pathRe = safeRegex(pattern.pathPattern)
      if (pathRe && !pathRe.test(pathWithHash) && !hasJobQueryHint) {
        continue
      }
    }
    return {
      matched: true,
      portalId: pattern.id,
      portalName: pattern.name,
      isKnownPortal: true,
      isAts: Boolean(pattern.ats),
      isCareerPath: CAREER_SUBDOMAIN_RE.test(host) || CAREER_PATH_RE.test(parsed.pathname),
      hasJobQueryHint,
      embeddedAtsFrame,
      canonicalUrl,
      score: pattern.ats ? 95 : 88,
    }
  }

  const isCareerSubdomain = CAREER_SUBDOMAIN_RE.test(host)
  const isCareerPath = CAREER_PATH_RE.test(parsed.pathname) || CAREER_PATH_RE.test(parsed.hash)

  let score = 0
  if (embeddedAtsFrame) score += 75
  if (isCareerSubdomain) score += 65
  if (isCareerPath) score += 55
  if (hasJobQueryHint) score += 35
  score = Math.min(100, score)

  const matched = score >= 35
  const fallbackName = embeddedAtsFrame
    ? `Embedded ATS (${embeddedAtsFrame})`
    : matched
      ? deriveCompanyNameFromHost(host)
      : null

  return {
    matched,
    portalId: embeddedAtsFrame ? `embedded:${embeddedAtsFrame}` : matched ? 'company_careers' : null,
    portalName: fallbackName,
    isKnownPortal: false,
    isAts: Boolean(embeddedAtsFrame),
    isCareerPath: isCareerSubdomain || isCareerPath,
    hasJobQueryHint,
    embeddedAtsFrame,
    canonicalUrl,
    score,
  }
}

export function deriveCompanyNameFromHost(hostname: string): string {
  const clean = hostname
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/^(careers|career|jobs|job|apply|talent|recruiting|recruitment|hiring|join|boards|app)\./, '')
  const parts = clean.split('.').filter(Boolean)
  const base = parts.length >= 2 ? parts[0] : clean
  return base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function extractDomainFromUrl(rawUrl: string): string | null {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '')
    return host || null
  } catch {
    return null
  }
}
