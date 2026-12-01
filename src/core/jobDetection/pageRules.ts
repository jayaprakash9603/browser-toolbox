/**
 * Versioned, configurable rule set for page-type recognition (portal / listing /
 * job-detail / negative evidence). Pure data + tiny helpers: no DOM, no network.
 *
 * Changing a weight or pattern here changes detection behaviour without touching
 * the scoring engine in `pageDetector.ts`. Bump PAGE_DETECTION_RULES_VERSION on
 * every change so stored analytics can be correlated with the rules that produced them.
 */

import { CAPTURE_BANDS } from './bands'

export const PAGE_DETECTION_RULES_VERSION = '2026.12.01-9'

export type PortalSignal =
  | 'exactAtsHost'
  | 'recruitmentPath'
  | 'recruitmentTitle'
  | 'jobDomStructure'
  | 'recruitmentMetadata'
  | 'jobVisibleText'

export type ListingSignal =
  | 'multipleJobCards'
  | 'multipleJobTitleLinks'
  | 'searchFilterControls'
  | 'repeatedLocation'
  | 'resultCount'
  | 'listingUrl'
  | 'portalSignature'

export type DetailSignal =
  | 'jobTitle'
  | 'jobDescription'
  | 'company'
  | 'location'
  | 'applyAction'
  | 'jobIdentifier'
  | 'employmentOrExperience'
  | 'detailUrl'
  | 'portalSignature'

export type NegativeCategory =
  | 'SEARCH_ENGINE'
  | 'TALENT_COMMUNITY'
  | 'JOB_ALERTS'
  | 'APPLICATION_TRACKER'
  | 'SAVED_JOBS'
  | 'EMPLOYER_PORTAL'
  | 'AGENCY_STAFFING'
  | 'LOGIN_SIGNUP'
  | 'PROFILE_SETTINGS'
  | 'GENERAL_SITE'
  | 'HOMEPAGE'
  | 'BLOG'
  | 'NEWS'
  | 'ADVICE'
  | 'SUPPORT'
  | 'PRICING'
  | 'PRODUCT'
  | 'LEGAL'
  | 'SOCIAL_FEED'
  | 'FORUM_COMMUNITY'
  | 'PDF_OR_FILE'
  | 'TECHNICAL'
  | 'NON_JOB_RECRUITMENT'

export interface NegativeRule {
  id: string
  category: NegativeCategory
  /** Points subtracted from listing and/or detail scores (ignored when hardBlock). */
  penalty: number
  /** Block the page entirely (score forced to 0, type = IGNORED). */
  hardBlock?: boolean
  /**
   * Every dimension that is specified must match (AND across host/path/text;
   * any pattern within one dimension is enough, OR within the list).
   */
  /** Regex sources matched against the pathname. */
  pathPatterns?: string[]
  /** Regex sources matched against the page title + visible text sample. */
  textPatterns?: string[]
  /** Regex sources matched against the hostname. */
  hostPatterns?: string[]
  /** Which page scores this penalty applies to. */
  appliesTo: 'listing' | 'detail' | 'both'
}

export interface PageDetectionRules {
  version: string
  portalWeights: Record<PortalSignal, number>
  listingWeights: Record<ListingSignal, number>
  detailWeights: Record<DetailSignal, number>
  /** Keywords (plain words, escaped before use) that signal recruitment content. */
  recruitmentKeywords: string[]
  /** Generic titles that must not count as a job title (e.g. the careers landing page heading). */
  genericTitles: string[]
  /** Path / query patterns indicating a listing (search results) page. */
  listingPathPatterns: string[]
  listingQueryKeys: string[]
  /** Path patterns indicating an individual job posting. */
  detailPathPatterns: string[]
  /** Query keys that identify an individual posting (e.g. /viewjob?jobId=123). */
  detailQueryKeys: string[]
  /** Posting path shapes that are only meaningful on a recognized ATS host. */
  atsDetailPathPatterns: string[]
  /** Anchor href patterns used to count job links on a listing page. */
  jobLinkHrefPatterns: string[]
  /** Minimum distinct job cards for the multi-job signal. */
  listingMinCards: number
  /** Minimum independent positive listing signal groups for a high-confidence listing. */
  listingMinIndependentGroups: number
  /** Score bands from the spec: [lower bound inclusive, band id]. */
  popupMinScore: { jobDetail: number; jobListing: number }
  /** Scores in this inclusive range may be sent to the AI classifier (ambiguous band). */
  aiFallbackRange: [number, number]
  negativeRules: NegativeRule[]
}

const COMMON_NON_JOB_PATHS = [
  '(^|/)(talent-?community|talent-?network|join-(our-)?talent|job-?alerts?|alerts|saved-?jobs|login|log-?in|signin|sign-in|register|signup|sign-up|dashboard|account|profile|my-?profile)(/|$)',
  '(^|/)(my-?applications|application-?(history|status|tracker|center|hub)|applied-?jobs?|candidate-?(home|portal|dashboard|login)|careers?-?profile|applications/(dashboard|home|status|tracker|applied))(/|$)',
]

export const PAGE_DETECTION_RULES: PageDetectionRules = {
  version: PAGE_DETECTION_RULES_VERSION,

  portalWeights: {
    exactAtsHost: 35,
    recruitmentPath: 20,
    recruitmentTitle: 10,
    jobDomStructure: 15,
    recruitmentMetadata: 10,
    jobVisibleText: 10,
  },

  listingWeights: {
    multipleJobCards: 25,
    multipleJobTitleLinks: 20,
    searchFilterControls: 15,
    repeatedLocation: 10,
    resultCount: 10,
    listingUrl: 10,
    portalSignature: 10,
  },

  detailWeights: {
    jobTitle: 15,
    jobDescription: 20,
    company: 10,
    location: 10,
    applyAction: 15,
    jobIdentifier: 10,
    employmentOrExperience: 5,
    detailUrl: 10,
    portalSignature: 5,
  },

  recruitmentKeywords: [
    'career',
    'careers',
    'job',
    'jobs',
    'hiring',
    'recruit',
    'recruitment',
    'vacancy',
    'vacancies',
    'opening',
    'openings',
    'opportunity',
    'opportunities',
    'position',
    'positions',
    'talent',
    'apply',
    'applicant',
    'candidate',
    'requisition',
    'employment',
    'work with us',
    'join our team',
  ],

  genericTitles: [
    'careers',
    'career',
    'jobs',
    'job search',
    'open positions',
    'openings',
    'home',
    'welcome',
    'job details',
    'job detail',
    'job posting',
    'applications',
    'my applications',
    'search jobs',
    'explore jobs',
    'explore careers',
    'search for your career',
    'dashboard',
    'your applications',
    'review your application',
    'review application',
    'application review',
    'submit application',
    'submit your application',
  ],

  listingPathPatterns: [
    '(^|/)(jobs|job-search|search/jobs|careers|career|openings|job-openings|positions|opportunities|search|find-jobs|vacancies|browse-jobs|job-listings|open-positions|jobsearch\\.ftl|joblist\\.ftl|sf/careers/jobsearch|careers/search|careers/jobs)/?$',
    '(^|/)(search|jobs|careers)/?(\\?|#|$)',
    '(^|/)careers/applications(/jobs/results)?/?$',
    '(^|/)jobs/results/?$',
    '(^|/)jobs/search/?$',
  ],
  listingQueryKeys: [
    'q',
    'keywords',
    'keyword',
    'search',
    'location',
    'city',
    'remote',
    'department',
    'team',
    'jobtype',
    'workplace',
    'employmenttype',
  ],

  detailPathPatterns: [
    '(^|/)(job|jobs|position|positions|opening|openings|vacancy|vacancies|posting|postings|requisition|requisitions|job-invite|job-details|job-detail)/[^/?#]+',
    '(^|/)careers/(job|jobs|positions?|openings?)/[^/?#]+',
    '(^|/)careers/applications/jobs/results/[^/?#]+',
    '(^|/)jobs/results/[^/?#]+',
    '(jobdetail|jobapply)\\.ftl',
    '(^|/)j/[A-Za-z0-9_-]+',
    '(^|/)viewjob(\\?|/|$)',
  ],
  /** Two-segment ATS posting paths, e.g. jobs.lever.co/{company}/{id}. Used only for ATS hosts. */
  atsDetailPathPatterns: ['^/[^/?#]+/[^/?#]+/?$'],
  detailQueryKeys: ['jobid', 'job_id', 'jk', 'vjk', 'jid', 'gh_jid', 'ashby_jid', 'currentjobid', 'reqid', 'req_id', 'requisitionid'],

  jobLinkHrefPatterns: [
    '(^|/)(job|jobs|position|positions|opening|openings|vacancy|vacancies|posting|requisition|job-invite|job-details|j)/[^/?#]+',
    '(^|/)jobs/results/[^/?#]+',
    '(jobdetail|jobapply|joblist|viewjob)\\.(ftl|jsp|aspx)?',
    '[?&](jk|jid|jobid|job_id|gh_jid|ashby_jid|currentjobid|reqid|req_id|requisitionid)=',
    '[?&]job=\\d{3,}',
  ],

  listingMinCards: 2,
  listingMinIndependentGroups: 2,
  popupMinScore: { jobDetail: 60, jobListing: 60 },
  aiFallbackRange: [40, 59],

  negativeRules: [
    {
      id: 'search_engine_results',
      category: 'SEARCH_ENGINE',
      penalty: 100,
      hardBlock: true,
      hostPatterns: ['(^|\\.)(google|bing|duckduckgo|yahoo|baidu|yandex)\\.[a-z.]+$'],
      pathPatterns: ['^/search(\\?|/|$)', '^/web(\\?|$)'],
      appliesTo: 'both',
    },
    {
      id: 'non_job_recruitment_pages',
      category: 'NON_JOB_RECRUITMENT',
      penalty: 35,
      pathPatterns: COMMON_NON_JOB_PATHS,
      appliesTo: 'both',
    },
    {
      id: 'talent_community',
      category: 'TALENT_COMMUNITY',
      penalty: 40,
      pathPatterns: ['(^|/)(talent[-_]?community|talent[-_]?network|join[-_]?talent)(/|$)'],
      textPatterns: ['join (our )?talent (community|network)', 'join our talent pool'],
      appliesTo: 'both',
    },
    {
      id: 'job_alerts',
      category: 'JOB_ALERTS',
      penalty: 40,
      pathPatterns: ['(^|/)(job[-_]?alerts?|email[-_]?alerts?)(/|$)'],
      textPatterns: ['create (a )?job alert', 'manage (your )?job alerts?'],
      appliesTo: 'both',
    },
    {
      id: 'application_tracker',
      category: 'APPLICATION_TRACKER',
      penalty: 40,
      pathPatterns: ['(^|/)(my[-_]?applications|application[-_]?history|candidate[-_]?home)(/|$)'],
      textPatterns: ['your application history', 'your applications', 'my applications', 'submitted \\(\\d+\\)'],
      appliesTo: 'both',
    },
    {
      id: 'saved_jobs',
      category: 'SAVED_JOBS',
      penalty: 35,
      pathPatterns: ['(^|/)(saved[-_]?jobs|bookmarks|favorites)(/|$)'],
      textPatterns: ['saved jobs', 'bookmarked jobs'],
      appliesTo: 'both',
    },
    {
      id: 'non_job_recruitment_text',
      category: 'NON_JOB_RECRUITMENT',
      penalty: 35,
      textPatterns: [
        'view your .{0,24}profile',
        'sign in to (apply|continue)',
        'create an account to apply',
      ],
      appliesTo: 'both',
    },
    {
      id: 'employer_portal',
      category: 'EMPLOYER_PORTAL',
      penalty: 40,
      pathPatterns: ['(^|/)(employers?|post[-_]?a[-_]?job|recruiter)(/|$)'],
      textPatterns: ['for (employers|recruiters)', 'post a job', 'employer dashboard'],
      appliesTo: 'both',
    },
    {
      id: 'agency_staffing',
      category: 'AGENCY_STAFFING',
      penalty: 30,
      textPatterns: ['recruitment agency', 'staffing agency', 'employee referral (program|bonus)'],
      appliesTo: 'both',
    },
    {
      id: 'login_signup',
      category: 'LOGIN_SIGNUP',
      penalty: 25,
      pathPatterns: ['(^|/)(login|sign[-_]?in|sign[-_]?up|register|auth)(/|$)'],
      appliesTo: 'both',
    },
    {
      id: 'profile_settings',
      category: 'PROFILE_SETTINGS',
      penalty: 30,
      pathPatterns: ['(^|/)(profile|settings|account|preferences)(/|$)'],
      appliesTo: 'both',
    },
    {
      id: 'general_company_pages',
      category: 'GENERAL_SITE',
      penalty: 30,
      pathPatterns: [
        '(^|/)(about-us|about(?!/(careers?|jobs))|contact|contact-us|investors?|investor-relations)(/|$)',
      ],
      appliesTo: 'both',
    },
    {
      id: 'news_pages',
      category: 'NEWS',
      penalty: 30,
      pathPatterns: ['(^|/)(press|news|media|press-releases)(/|$)'],
      appliesTo: 'both',
    },
    {
      id: 'pricing_pages',
      category: 'PRICING',
      penalty: 35,
      pathPatterns: ['(^|/)(pricing|plans|checkout)(/|$)'],
      appliesTo: 'both',
    },
    {
      id: 'support_pages',
      category: 'SUPPORT',
      penalty: 30,
      pathPatterns: ['(^|/)(support|help|faq|contact-support)(/|$)'],
      appliesTo: 'both',
    },
    {
      id: 'product_pages',
      category: 'PRODUCT',
      penalty: 30,
      pathPatterns: ['(^|/)(products?|features|platform|solutions)(/|$)'],
      appliesTo: 'both',
    },
    {
      id: 'legal_pages',
      category: 'LEGAL',
      penalty: 40,
      pathPatterns: ['(^|/)(privacy|terms|legal|cookies|gdpr)(/|$)'],
      appliesTo: 'both',
    },
    {
      id: 'advice_and_blog_articles',
      category: 'BLOG',
      penalty: 40,
      pathPatterns: ['(^|/)(blog|articles?|insights|resources|guides)(/|$)'],
      appliesTo: 'both',
    },
    {
      id: 'advice_text',
      category: 'ADVICE',
      penalty: 40,
      textPatterns: ['how to (write|prepare|ace)', 'interview tips', 'career advice', 'resume tips'],
      appliesTo: 'both',
    },
    {
      id: 'social_feed',
      category: 'SOCIAL_FEED',
      penalty: 40,
      hostPatterns: ['(^|\\.)(twitter|x|facebook|instagram|tiktok)\\.[a-z.]+$'],
      appliesTo: 'both',
    },
    {
      id: 'social_profile_identity',
      category: 'SOCIAL_FEED',
      penalty: 50,
      textPatterns: [
        '\\d+\\s+followers',
        '\\d+\\s+following',
        '\\b(he|she|they)/(him|her|them)\\b',
        'edit profile',
      ],
      appliesTo: 'both',
    },
    {
      id: 'forum_community',
      category: 'FORUM_COMMUNITY',
      penalty: 30,
      pathPatterns: ['(^|/)(forum|community|discussions?|comments)(/|$)'],
      appliesTo: 'both',
    },
    {
      id: 'site_homepage',
      category: 'HOMEPAGE',
      penalty: 20,
      pathPatterns: ['^/?$'],
      appliesTo: 'detail',
    },
    {
      id: 'pdf_document',
      category: 'PDF_OR_FILE',
      penalty: 100,
      hardBlock: true,
      pathPatterns: ['\\.pdf$'],
      appliesTo: 'both',
    },
  ],
}

/**
 * Validates a rule-supplied regex source before it is compiled. Rejects oversized
 * patterns and the nested-quantifier shapes that cause catastrophic backtracking
 * (e.g. `(a+)+`, `(a|b*)*`). Returns null when the pattern is unsafe or invalid.
 */
export function compileRuleRegex(source: string, flags = 'i'): RegExp | null {
  if (typeof source !== 'string' || source.length === 0 || source.length > 300) return null
  // A group whose body contains a quantifier, itself followed by a quantifier.
  if (/\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)(?:[+*]|\{\d*,?\d*\})/.test(source)) return null
  // Backreferences are a common backtracking amplifier and not needed by any rule.
  if (/\\[1-9]/.test(source)) return null
  try {
    return new RegExp(source, flags)
  } catch {
    return null
  }
}

/** Builds a case-insensitive word-boundary regex from plain phrases (escaped, never user regex). */
export function phrasesToRegex(phrases: readonly string[]): RegExp {
  const escaped = phrases
    .map((p) => p.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'))
    .filter(Boolean)
  return new RegExp(`(?<![a-z0-9])(?:${escaped.join('|')})(?![a-z0-9])`, 'i')
}

const LISTING_HUB_SEGMENTS = new Set([
  'applications',
  'jobs',
  'results',
  'search',
  'openings',
  'open-positions',
  'job-search',
  'browse',
  'explore',
  'jobsearch',
])

const GENERIC_TITLE_PREFIX =
  /^(hello|hi|hey|welcome)\b|^(search for your career|explore (your )?(next )?(job|jobs|career|careers|role|roles|openings)|find (your )?next (job|role)|browse (jobs|careers|openings)|(jobs?|careers?)\s+at\s+|(job|jobs|career|careers)\s+(details?|search|home|portal|board))\b/i

/** Profile chrome in a heading: pronouns, @handles, follower counts — not a job title. */
const PROFILE_HEADING_RE =
  /\b(he|she|they|xe|ze)\/(him|her|them|hir|zir)\b|\b(followers?|following|contributions?)\b|(^|\s)@[\w.-]{2,}\b/i

function normalizeDetectedTitle(title: string): string {
  return title
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:]+$/g, '')
}

/**
 * True when a heading or document title is careers chrome, not an individual role.
 * Greeting headings ("Hello, Ada") and search-hub titles must not count as a job title.
 */
export function isGenericJobTitle(title: string | null | undefined): boolean {
  if (!title) return true
  const normalized = normalizeDetectedTitle(title)
  if (normalized.length < 3) return true
  const withoutSite = normalized.replace(/\s*[-|–—•]\s*[a-z0-9 .&]+$/i, '').trim()
  const candidates = [normalized, withoutSite]
  for (const value of candidates) {
    if (PAGE_DETECTION_RULES.genericTitles.includes(value)) return true
    if (GENERIC_TITLE_PREFIX.test(value)) return true
  }
  return false
}

/**
 * True when a heading is a person or social-profile identity, not a role.
 * Used so a profile name cannot satisfy the job-title step of the detection chain.
 */
export function isProfileLikeHeading(title: string | null | undefined): boolean {
  if (!title) return false
  return PROFILE_HEADING_RE.test(title.replace(/\s+/g, ' ').trim())
}

/**
 * Search hubs and application boards (many jobs), not a single posting URL.
 * `/careers/applications/jobs/results/{id}` is a detail and returns false.
 */
export function isListingHubPath(pathname: string): boolean {
  if (isCandidateTrackerPath(pathname)) return false
  const segments = pathname.toLowerCase().replace(/\/+$/, '').split('/').filter(Boolean)
  if (segments.length === 0) return false
  const last = segments[segments.length - 1] ?? ''
  const lastTwo = segments.slice(-2).join('/')
  if (lastTwo === 'jobs/results' || lastTwo === 'jobs/search' || lastTwo === 'careers/applications') return true
  if (segments.includes('careers') && last === 'applications' && !segments.includes('results')) return true
  return LISTING_HUB_SEGMENTS.has(last) && segments.some((part) => part === 'careers' || part === 'jobs' || part === 'job')
}

const TRACKER_LAST_SEGMENTS = new Set(['dashboard', 'applied', 'userhome', 'user-home'])
const CAREER_CONTEXT_SEGMENTS = new Set(['careers', 'career', 'jobs', 'job', 'applications', 'candidate', 'talent'])

/**
 * Candidate home / application-tracker URLs (jobs the person already applied to),
 * not a public job posting or a job-search listing.
 */
const APPLY_FLOW_SEGMENT = /^(apply|application|applications)$/
const APPLY_END_STEP = /^(review|submit|confirm|summary|preview|checkout)$/

/**
 * Last step of an application wizard (review / submit / confirm), identified from
 * the path alone. Host-agnostic: `/apply/{id}/review`, `/applications/apply/{id}/review`,
 * `/review-application`. Not a posting and not a tracker dashboard.
 */
export function isApplicationEndPath(pathname: string): boolean {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '')
  const segments = normalized.split('/').filter(Boolean)
  if (segments.length === 0) return false
  const last = segments[segments.length - 1] ?? ''
  const inApplyFlow = segments.some((part) => APPLY_FLOW_SEGMENT.test(part) || part.startsWith('apply-'))
  if (APPLY_END_STEP.test(last) && inApplyFlow) return true
  const joined = segments.join('/')
  return /(^|\/)(review-application|application-review|review-and-submit|submit-application|confirm-application)(\/|$)/.test(
    joined,
  )
}

export function isCandidateTrackerPath(pathname: string): boolean {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '')
  const segments = normalized.split('/').filter(Boolean)
  if (segments.length === 0) return false
  const last = segments[segments.length - 1] ?? ''
  if (/applications\/(dashboard|home|status|tracker|applied)(\/|$)/.test(normalized)) return true
  if (
    /(^|\/)(my-?applications?|my-?jobs|application-?(history|status|tracker|center|hub)|applied-?jobs?|candidate-?(home|portal|dashboard)|careers?-?profile|job-?tracker)(\/|$)/.test(
      normalized,
    )
  ) {
    return true
  }
  if (TRACKER_LAST_SEGMENTS.has(last) && segments.some((part) => CAREER_CONTEXT_SEGMENTS.has(part))) return true
  return false
}

/**
 * Copy that belongs on "jobs I already applied to" dashboards:
 * status tabs such as Submitted (1) / Draft (0) / Archive (3).
 * Greeting + profile CTAs alone are not enough — those also appear on search hubs.
 */
export function hasCandidateTrackerText(titleAndText: string): boolean {
  const text = titleAndText.toLowerCase()
  const submitted = /\bsubmitted\s*\(\d+\)/.test(text)
  const draft = /\bdrafts?\s*\(\d+\)/.test(text)
  const archive = /\barchiv(e|ed|ive)\s*\(\d+\)/.test(text)
  const inProgress = /\b(in[- ]progress|pending)\s*\(\d+\)/.test(text)
  if (submitted && (draft || archive || inProgress)) return true
  if (/\b(your|my)\s+applications\b/.test(text) && (submitted || draft || archive)) return true
  return false
}

export type ConfidenceBand =
  | 'IGNORE' // 0-19
  | 'MONITOR' // 20-39
  | 'CONTINUE_ANALYSIS' // 40-59
  | 'RECOGNIZED' // silentMin to promptMin-1 (60-69)
  | 'HIGH' // promptMin to promptMax (70-80): identity prompt band
  | 'VERY_HIGH' // eligibleMin and above (81-100)

/** Cut points come from the shared bands file, so the analytic band and capture band agree. */
export function confidenceBand(score: number): ConfidenceBand {
  if (score >= CAPTURE_BANDS.eligibleMin) return 'VERY_HIGH'
  if (score >= CAPTURE_BANDS.promptMin) return 'HIGH'
  if (score >= CAPTURE_BANDS.silentMin) return 'RECOGNIZED'
  if (score >= 40) return 'CONTINUE_ANALYSIS'
  if (score >= 20) return 'MONITOR'
  return 'IGNORE'
}
