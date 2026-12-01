/**
 * Page-type detection: independent portal / listing / job-detail scores (0-100),
 * negative-evidence penalties, and the popup action each page type may trigger.
 *
 * Two layers:
 *  - `detectPageType(input)` is PURE: it scores a `PageDetectionInput` against the rules.
 *  - `collectPageDetectionInput(doc, url, parts)` reads a Document (privacy-safe: it only
 *    reads structure, link hrefs and a bounded text sample; never form values).
 *
 * This runs alongside the submission engine in `index.ts` and does not change its
 * `classification`. Consumers can read `PageAnalysisSnapshot.pageDetection`.
 */

import {
  compileRuleRegex,
  confidenceBand,
  type ConfidenceBand,
  type DetailSignal,
  hasCandidateTrackerText,
  isApplicationEndPath,
  isCandidateTrackerPath,
  isGenericJobTitle,
  isListingHubPath,
  type ListingSignal,
  PAGE_DETECTION_RULES,
  type PageDetectionRules,
  type PortalSignal,
  phrasesToRegex,
} from './pageRules'
import {
  composeExplainableResult,
  jobDetailHits,
  listingHits,
  scoreDimension,
  type ExplainableDetectionResult,
} from './confidenceEngine'
import { detectDescriptionSections, hasResponsibilityOrRequirement } from './descriptionSections'
import { boundedText } from './domAnalyzer'
import { countJsonLdJobPostings } from './structuredData'
import type { ExtractedJobData, FormAnalysisResult, PortalMatchResult, SemanticSignals } from './types'

export type DetectedPageType =
  | 'IGNORED'
  | 'RECRUITMENT_PORTAL' // careers landing page, no individual job or listing evidence
  | 'JOB_LISTING'
  | 'JOB_LISTING_EMPTY'
  | 'JOB_DETAIL'
  | 'RECRUITMENT_NON_JOB' // talent community, alerts, login, dashboards
  | 'NOT_RECRUITMENT'

/** What the UI may show. Listings never trigger the Save Job prompt. */
export type PagePopupAction = 'NONE' | 'SHOW_SAVE_JOB_PROMPT' | 'SHOW_LISTING_NOTICE'

export interface PageDetectionInput {
  url: string
  hostname: string
  pathname: string
  search: string
  title: string
  /** Bounded, whitespace-normalised visible text sample (<= 6000 chars). */
  textSample: string
  restricted: boolean
  hasCaptcha: boolean
  hasPasswordField: boolean
  hasStructuredJobPosting: boolean
  hasRecruitmentMetaDescription: boolean
  portal: Pick<PortalMatchResult, 'matched' | 'isKnownPortal' | 'isAts' | 'isCareerPath' | 'portalName'> & {
    embeddedAtsFrame?: string | null
  }
  job: Pick<ExtractedJobData, 'jobTitle' | 'companyName' | 'jobLocation' | 'jobDescription' | 'jobId' | 'requisitionId' | 'employmentType' | 'experienceRequired'>
  applyButtonsCount: number
  hasJobDescriptionSection: boolean
  formCount: number
  /** DOM-derived listing metrics. */
  listing: {
    jobCardCount: number
    jobTitleLinkCount: number
    searchFilterControlCount: number
    repeatedLocationCount: number
    hasResultCountText: boolean
    hasEmptyResultsText: boolean
  }
}

export interface PageDetectionScores {
  portal: number
  listing: number
  detail: number
}

export interface PageDetectionResult {
  rulesVersion: string
  pageType: DetectedPageType
  scores: PageDetectionScores
  /** Band of the score that decided the page type. */
  band: ConfidenceBand
  popupAction: PagePopupAction
  /** True when the best score falls in the ambiguous band and deterministic rules cannot decide. */
  needsAiClassification: boolean
  /** True only when a detail page reached the save-prompt threshold. */
  isSaveCandidate: boolean
  positiveSignals: string[]
  negativeSignals: string[]
  ignoredReason: string | null
  explainable?: ExplainableDetectionResult
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function matchesAny(sources: readonly string[] | undefined, haystack: string): string | null {
  if (!sources?.length || !haystack) return null
  for (const source of sources) {
    const re = compileRuleRegex(source)
    if (re && re.test(haystack)) return source
  }
  return null
}

const RESTRICTED_SCHEME = /^(chrome|chrome-extension|edge|about|moz-extension|view-source|devtools|file):/i

/** A rule matches when every dimension it specifies matches (AND across dimensions). */
function negativeRuleMatches(
  rule: PageDetectionRules['negativeRules'][number],
  input: PageDetectionInput,
  textHaystack: string,
): boolean {
  const dimensions: boolean[] = []
  if (rule.hostPatterns) dimensions.push(matchesAny(rule.hostPatterns, input.hostname) !== null)
  if (rule.pathPatterns) dimensions.push(matchesAny(rule.pathPatterns, input.pathname) !== null)
  if (rule.textPatterns) dimensions.push(matchesAny(rule.textPatterns, textHaystack) !== null)
  return dimensions.length > 0 && dimensions.every(Boolean)
}

/** Pure scoring. Never throws; unsafe rule patterns are skipped. */
export function detectPageType(
  input: PageDetectionInput,
  rules: PageDetectionRules = PAGE_DETECTION_RULES,
): PageDetectionResult {
  const positive: string[] = []
  const negative: string[] = []
  const ignored = (reason: string): PageDetectionResult => ({
    rulesVersion: rules.version,
    pageType: 'IGNORED',
    scores: { portal: 0, listing: 0, detail: 0 },
    band: 'IGNORE',
    popupAction: 'NONE',
    needsAiClassification: false,
    isSaveCandidate: false,
    positiveSignals: [],
    negativeSignals: [reason],
    ignoredReason: reason,
  })

  if (input.restricted || RESTRICTED_SCHEME.test(input.url)) return ignored('restricted_or_browser_page')
  if (input.hasCaptcha) return ignored('captcha_page')

  const pathAndQuery = `${input.pathname}${input.search}`
  const textHaystack = `${input.title}\n${input.textSample}`

  // ---- Negative evidence -------------------------------------------------------
  let penaltyListing = 0
  let penaltyDetail = 0
  for (const rule of rules.negativeRules) {
    if (!negativeRuleMatches(rule, input, textHaystack)) continue
    if (rule.hardBlock) return ignored(rule.id)
    negative.push(rule.id)
    if (rule.appliesTo !== 'detail') penaltyListing += rule.penalty
    if (rule.appliesTo !== 'listing') penaltyDetail += rule.penalty
  }

  const recruitmentWords = phrasesToRegex(rules.recruitmentKeywords)
  const titleIsRecruitment = recruitmentWords.test(input.title)
  const textHasRecruitment = recruitmentWords.test(input.textSample)
  const keywordHits = (input.textSample.match(new RegExp(recruitmentWords.source, 'gi')) ?? []).length

  const listingHub = isListingHubPath(input.pathname)
  const candidateTracker = isCandidateTrackerPath(input.pathname) || hasCandidateTrackerText(textHaystack)
  if (candidateTracker) negative.push('candidate_tracker')
  const pathIsListing =
    listingHub ||
    matchesAny(rules.listingPathPatterns, input.pathname) !== null ||
    rules.listingQueryKeys.some((key) => new RegExp(`[?&]${key}=`, 'i').test(input.search))
  const pathIsDetail =
    !listingHub &&
    (matchesAny(rules.detailPathPatterns, pathAndQuery) !== null ||
      // ATS postings use /{company}/{id} (Lever, Ashby, SmartRecruiters); only on known ATS hosts.
      (input.portal.isAts && matchesAny(rules.atsDetailPathPatterns, input.pathname) !== null) ||
      rules.detailQueryKeys.some((key) => new RegExp(`[?&]${key}=`, 'i').test(input.search)))

  // ---- Portal score -----------------------------------------------------------
  const portalSignals: Record<PortalSignal, boolean> = {
    // An embedded ATS frame (iframe to a known ATS host) counts as an exact ATS signal.
    exactAtsHost: input.portal.matched && (input.portal.isKnownPortal || Boolean(input.portal.embeddedAtsFrame)),
    recruitmentPath: input.portal.isCareerPath || pathIsListing || pathIsDetail,
    recruitmentTitle: titleIsRecruitment,
    jobDomStructure:
      input.listing.jobCardCount >= 2 || input.listing.jobTitleLinkCount >= 1 || input.hasJobDescriptionSection,
    recruitmentMetadata: input.hasStructuredJobPosting || input.hasRecruitmentMetaDescription,
    jobVisibleText: keywordHits >= 2 && textHasRecruitment,
  }
  let portalRaw = 0
  for (const key of Object.keys(portalSignals) as PortalSignal[]) {
    if (portalSignals[key]) {
      portalRaw += rules.portalWeights[key]
      positive.push(`portal:${key}`)
    }
  }
  const portalScore = clamp(portalRaw)

  // ---- Listing score ----------------------------------------------------------
  const listingSignals: Record<ListingSignal, boolean> = {
    multipleJobCards: input.listing.jobCardCount >= rules.listingMinCards,
    multipleJobTitleLinks: input.listing.jobTitleLinkCount >= 2,
    searchFilterControls: input.listing.searchFilterControlCount >= 1,
    repeatedLocation: input.listing.repeatedLocationCount >= 2,
    resultCount: input.listing.hasResultCountText,
    listingUrl: pathIsListing,
    portalSignature: input.portal.matched,
  }
  let listingRaw = 0
  for (const key of Object.keys(listingSignals) as ListingSignal[]) {
    if (listingSignals[key]) listingRaw += rules.listingWeights[key]
  }
  // Independent groups: cards/links, controls, location/result-count, URL, portal.
  const independentGroups = [
    listingSignals.multipleJobCards || listingSignals.multipleJobTitleLinks,
    listingSignals.searchFilterControls,
    listingSignals.repeatedLocation || listingSignals.resultCount,
    listingSignals.listingUrl,
    listingSignals.portalSignature,
  ].filter(Boolean).length
  let listingScore = clamp(listingRaw - penaltyListing)
  // Spec: at least two independent positive signals before a high-confidence listing.
  if (independentGroups < rules.listingMinIndependentGroups) listingScore = Math.min(listingScore, 59)
  for (const key of Object.keys(listingSignals) as ListingSignal[]) {
    if (listingSignals[key]) positive.push(`listing:${key}`)
  }

  // ---- Detail score -----------------------------------------------------------
  const hasTitle = Boolean(input.job.jobTitle && input.job.jobTitle.trim().length >= 3 && !isGenericJobTitle(input.job.jobTitle))
  const hasDescription = Boolean(
    (input.job.jobDescription && input.job.jobDescription.length >= 160) || input.hasJobDescriptionSection,
  )
  const hasApply = input.applyButtonsCount > 0
  const detailSignals: Record<DetailSignal, boolean> = {
    jobTitle: hasTitle,
    jobDescription: hasDescription,
    company: Boolean(input.job.companyName && input.job.companyName.trim().length >= 2),
    location: Boolean(input.job.jobLocation),
    applyAction: hasApply,
    jobIdentifier: Boolean(input.job.jobId || input.job.requisitionId),
    employmentOrExperience: Boolean(input.job.employmentType || input.job.experienceRequired),
    detailUrl: pathIsDetail,
    portalSignature: input.portal.matched,
  }
  let detailRaw = 0
  for (const key of Object.keys(detailSignals) as DetailSignal[]) {
    if (detailSignals[key]) {
      detailRaw += rules.detailWeights[key]
      positive.push(`detail:${key}`)
    }
  }
  let detailScore = clamp(detailRaw - penaltyDetail)

  // Gate: a job title alone must never classify a page as a job detail page.
  // Requires a credible recruitment signal + title + description + one supporting field.
  const credible = portalSignals.exactAtsHost || portalSignals.recruitmentPath || hasApply || input.hasStructuredJobPosting
  const supporting = [
    detailSignals.company,
    detailSignals.location,
    detailSignals.jobIdentifier,
    detailSignals.employmentOrExperience,
    detailSignals.detailUrl,
    detailSignals.applyAction,
  ].filter(Boolean).length
  const detailGatePassed = credible && hasTitle && hasDescription && supporting >= 1
  if (!detailGatePassed) detailScore = Math.min(detailScore, 59)

  // ---- Decision ---------------------------------------------------------------
  let pageType: DetectedPageType
  let decisive: number
  const listingLooksReal = listingScore >= rules.popupMinScore.jobListing && independentGroups >= rules.listingMinIndependentGroups
  const multiJobListing =
    listingLooksReal && (input.listing.jobCardCount >= 3 || input.listing.jobTitleLinkCount >= 3)
  // Applied-job dashboards and candidate homes are never a posting or a search list,
  // even when they show one role card that looks like a complete job.
  if (candidateTracker) {
    pageType = 'RECRUITMENT_NON_JOB'
    decisive = portalScore
  } else if (multiJobListing || (listingLooksReal && (listingHub || listingScore >= detailScore))) {
    pageType = 'JOB_LISTING'
    decisive = listingScore
  } else if (detailGatePassed && detailScore >= rules.popupMinScore.jobDetail) {
    pageType = 'JOB_DETAIL'
    decisive = detailScore
  } else if (listingLooksReal) {
    pageType = 'JOB_LISTING'
    decisive = listingScore
  } else if (input.listing.hasEmptyResultsText && pathIsListing && (input.portal.matched || portalScore >= 20)) {
    pageType = 'JOB_LISTING_EMPTY'
    decisive = portalScore
  } else if (
    negative.some(
      (id) =>
        id === 'non_job_recruitment_pages' ||
        id === 'employer_and_agency_pages' ||
        id === 'employer_portal' ||
        id === 'application_tracker' ||
        id === 'talent_community',
    ) &&
    portalScore >= 20
  ) {
    pageType = 'RECRUITMENT_NON_JOB'
    decisive = portalScore
  } else if (portalScore >= 40 && (input.portal.isCareerPath || input.portal.isKnownPortal || titleIsRecruitment)) {
    pageType = 'RECRUITMENT_PORTAL'
    decisive = portalScore
  } else {
    pageType = 'NOT_RECRUITMENT'
    decisive = Math.max(portalScore, listingScore, detailScore)
  }

  const band = confidenceBand(decisive)
  const applicationEnd = isApplicationEndPath(input.pathname)
  const popupAction: PagePopupAction = applicationEnd
    ? 'NONE'
    : pageType === 'JOB_DETAIL' && detailScore >= rules.popupMinScore.jobDetail
      ? 'SHOW_SAVE_JOB_PROMPT'
      : pageType === 'JOB_LISTING' && listingScore >= rules.popupMinScore.jobListing
        ? 'SHOW_LISTING_NOTICE'
        : 'NONE'

  const bestAmbiguous = Math.max(portalScore, listingScore, detailScore)
  const [aiLow, aiHigh] = rules.aiFallbackRange
  const needsAiClassification =
    bestAmbiguous >= aiLow && bestAmbiguous <= aiHigh && pageType !== 'JOB_DETAIL' && pageType !== 'JOB_LISTING'

  const descriptionSections = detectDescriptionSections(
    [input.title],
    `${input.job.jobDescription ?? ''}\n${input.textSample}`,
  )
  const listingScored = scoreDimension({
    dimension: 'job_listing',
    hits: listingHits({
      careersOrAtsUrl: pathIsListing || input.portal.isCareerPath || input.portal.isAts,
      repeatedJobCards: listingSignals.multipleJobCards,
      cardCount: input.listing.jobCardCount,
      jobTitles: listingSignals.multipleJobTitleLinks,
      jobLinks: listingSignals.multipleJobTitleLinks,
      locationOrDepartment: listingSignals.repeatedLocation,
      listingHeadingOrFilters: listingSignals.searchFilterControls || listingSignals.resultCount,
      applyOrViewActions: input.applyButtonsCount > 0,
    }),
    negatives: negative,
    patterns: positive.filter((item) => item.startsWith('listing:')),
  })
  const detailsScored = scoreDimension({
    dimension: 'job_details',
    hits: jobDetailHits({
      jobIdentifier: detailSignals.jobIdentifier || detailSignals.detailUrl,
      validTitle: hasTitle,
      jobDescription: hasDescription,
      company: detailSignals.company,
      location: detailSignals.location,
      responsibilitiesOrRequirements: hasResponsibilityOrRequirement(descriptionSections),
      applyAction: hasApply,
      employmentOrExperience: detailSignals.employmentOrExperience,
      atsOrSchema: input.hasStructuredJobPosting || input.portal.isAts,
    }),
    negatives: negative,
    patterns: positive.filter((item) => item.startsWith('detail:')),
  })
  const explainable = composeExplainableResult({
    pageType,
    jobSessionId: '',
    primary: pageType === 'JOB_LISTING' || pageType === 'JOB_LISTING_EMPTY' ? 'job_listing' : 'job_details',
    dimensions: { job_listing: listingScored, job_details: detailsScored },
  })

  return {
    rulesVersion: rules.version,
    pageType,
    scores: { portal: portalScore, listing: listingScore, detail: detailScore },
    band,
    popupAction,
    needsAiClassification,
    isSaveCandidate: popupAction === 'SHOW_SAVE_JOB_PROMPT',
    positiveSignals: positive,
    negativeSignals: negative,
    ignoredReason: null,
    explainable,
  }
}

// ---------------------------------------------------------------------------
// DOM collection (read-only, structural; never reads input values)
// ---------------------------------------------------------------------------

const JOB_CARD_SELECTOR = [
  'article',
  'li',
  '[role="listitem"]',
  '[data-job-id]',
  '[data-testid*="job" i]',
  '[class*="job-card" i]',
  '[class*="job-listing" i]',
  '[class*="job-result" i]',
  '[class*="posting" i]',
  '[class*="position-card" i]',
  '[class*="opening" i]',
  '[class*="vacancy" i]',
].join(',')

const RESULT_COUNT_RE = /\b[\d,]+\s+(jobs?|results?|openings?|positions?|vacancies)\b/i
const EMPTY_RESULTS_RE = /\b(no|0|zero)\s+(matching\s+)?(jobs?|results?|openings?|positions?|vacancies)\b|no matching (jobs|results)/i
const RECRUITMENT_META_RE = /\b(career|careers|job|jobs|hiring|recruit|vacanc|opening|position)\b/i

export interface PageDetectionParts {
  portal: PortalMatchResult
  job: PageDetectionInput['job']
  form: Pick<FormAnalysisResult, 'hasCaptcha' | 'formCount'>
  semantic: Pick<SemanticSignals, 'applyButtonsCount' | 'hasJobDescriptionSection'>
}

export function collectPageDetectionInput(
  doc: Document,
  url: string,
  parts: PageDetectionParts,
  rules: PageDetectionRules = PAGE_DETECTION_RULES,
): PageDetectionInput {
  let hostname = ''
  let pathname = ''
  let search = ''
  let restricted: boolean
  try {
    const parsed = new URL(url)
    hostname = parsed.hostname.toLowerCase()
    pathname = parsed.pathname
    search = parsed.search
    restricted = !/^https?:$/.test(parsed.protocol)
  } catch {
    restricted = true
  }

  const textSample = boundedText(doc.body, 6000)

  // Distinct job cards: candidate containers that link to a job-looking URL (or carry a job id attribute).
  const jobLinkRes = rules.jobLinkHrefPatterns.map((p) => compileRuleRegex(p)).filter((r): r is RegExp => r !== null)
  const isJobHref = (href: string | null): boolean => {
    if (!href) return false
    let target = href
    try {
      const resolved = new URL(href, url)
      target = `${resolved.pathname}${resolved.search}`
    } catch {
      /* keep raw */
    }
    return jobLinkRes.some((re) => re.test(target))
  }

  const jobTitleLinks = new Set<string>()
  const cardSet = new Set<Element>()
  for (const anchor of Array.from(doc.querySelectorAll('a[href]')).slice(0, 2000)) {
    const href = anchor.getAttribute('href')
    const text = (anchor.textContent || '').replace(/\s+/g, ' ').trim()
    if (!isJobHref(href) || text.length < 4 || text.length > 140) continue
    jobTitleLinks.add(href || '')
    const card = anchor.closest(JOB_CARD_SELECTOR)
    if (card) cardSet.add(card)
  }
  for (const el of Array.from(doc.querySelectorAll('[data-job-id]')).slice(0, 500)) cardSet.add(el)

  const searchFilterControlCount = doc.querySelectorAll(
    'input[type="search"], input[name*="keyword" i], input[name="q"], input[placeholder*="job" i], input[placeholder*="location" i], select, [role="combobox"], [aria-label*="filter" i]',
  ).length

  const repeatedLocationCount = doc.querySelectorAll('[class*="location" i], [data-testid*="location" i]').length

  const ldScripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))
  const hasStructuredJobPosting = ldScripts.some((s) => /"@type"\s*:\s*"JobPosting"/i.test(s.textContent || ''))
  const jsonLdPostingCount = countJsonLdJobPostings(doc)
  const metaDescription = doc.querySelector('meta[name="description"]')?.getAttribute('content') || ''

  return {
    url,
    hostname,
    pathname,
    search,
    title: (doc.title || '').trim().slice(0, 300),
    textSample,
    restricted,
    hasCaptcha: parts.form.hasCaptcha,
    hasPasswordField: doc.querySelectorAll('input[type="password"]').length > 0,
    hasStructuredJobPosting,
    hasRecruitmentMetaDescription: RECRUITMENT_META_RE.test(metaDescription),
    portal: parts.portal,
    job: parts.job,
    applyButtonsCount: parts.semantic.applyButtonsCount,
    hasJobDescriptionSection: parts.semantic.hasJobDescriptionSection,
    formCount: parts.form.formCount,
    listing: {
      jobCardCount: Math.max(cardSet.size, jsonLdPostingCount >= 2 ? jsonLdPostingCount : 0),
      jobTitleLinkCount: jobTitleLinks.size,
      searchFilterControlCount,
      repeatedLocationCount,
      hasResultCountText: RESULT_COUNT_RE.test(textSample),
      hasEmptyResultsText: EMPTY_RESULTS_RE.test(textSample),
    },
  }
}
