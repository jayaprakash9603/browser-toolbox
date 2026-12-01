/**
 * Page identity: decides whether a page is a careers landing page, a job-list page or a
 * single job-detail page, and whether the UI may show the identity popup.
 *
 * Pure: it scores a `PageIdentityInput` (counts and flags read from the DOM by
 * `pageIdentityDom.ts`). Nothing here touches the DOM or the network.
 *
 * Rules:
 *  - Evidence families are capped once each, so one repeated signal cannot inflate the score.
 *  - A popup needs score >= the display threshold, at least two strong families,
 *    and a content family for that page type. Hostname, path and headings never open a popup alone.
 *  - Structured job data counts only on a single-job page. On a list it is a penalty.
 *  - A landing page displays with a careers host OR careers path, plus content (job search
 *    or careers navigation). A careers host with a generic search box stays below the threshold.
 *
 * Weights are design proposals checked against live samples (Apple search, Microsoft
 * location list, Microsoft job detail, Microsoft careers home). Calibration must confirm them.
 */

import { CAPTURE_BANDS } from './bands'

/** Save-job identity still uses the shared PROMPT band (70 by default). */
export const IDENTITY_DISPLAY_THRESHOLD = CAPTURE_BANDS.promptMin
/** Informational “careers / job list detected” toasts use the silent band (60). */
export const IDENTITY_INFO_THRESHOLD = CAPTURE_BANDS.silentMin
/** Minimum points for a family to count as a strong, contributing signal. */
export const STRONG_FAMILY_POINTS = 5
/** A list needs at least this many distinct job-detail links in the main content. */
export const LIST_MIN_JOB_LINKS = 3
/** Link counts above this are capped, so a runaway count cannot dominate the score. */
export const LIST_MAX_COUNTED_LINKS = 50

export type IdentityKind = 'JOB_DETAIL' | 'JOB_LIST' | 'CAREERS_LANDING' | 'NONE'

/** List and detail families. */
export type IdentityFamily = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I'

export const IDENTITY_FAMILY_WEIGHTS: Record<IdentityFamily, number> = {
  A: 10, // URL path matches a careers or job section (supporting)
  B: 10, // hostname: careers or jobs subdomain, or known career site (never sufficient alone)
  C: 20, // ATS fingerprint: known ATS host or an embedded ATS frame (content)
  D: 30, // repeated job-detail links inside the main content (content); 15 for exactly two
  E: 10, // search form with job vocabulary AND a location field
  F: 5, // result-count text, only together with D or E
  G: 5, // real filter controls (two or more), only together with D or E
  H: 20, // one valid JobPosting matching the visible title (content on detail pages)
  I: 5, // title or headings use career or job words (corroborating)
}

/** Landing pages use their own weights: a careers host plus a job search is the signal. */
export const LANDING_FAMILY_WEIGHTS = {
  A: 10, // careers path (for example /careers/)
  B: 20, // careers or jobs host, known career site, or a careers path (surface)
  E: 25, // job search with keyword and location fields (content family for a landing page)
  I: 15, // headings or title use career words
  J: 20, // careers navigation: three or more links to career sections
} as const

export interface PageIdentityInput {
  url: string
  restricted: boolean
  hasCaptcha: boolean
  title: string
  /** Visible h1/h2 headings, already trimmed. */
  headings: string[]
  /** Path and host evidence. */
  pathLooksCareers: boolean
  hostLooksCareers: boolean
  knownCareerSite: boolean
  /** ATS evidence. */
  atsHost: boolean
  embeddedAtsFrame: boolean
  /** Main-content evidence, visible elements only, distinct hrefs only. */
  distinctJobLinks: number
  searchFormWithJobAndLocation: boolean
  filterControlCount: number
  resultCountText: boolean
  /** Visible career-section links in the page header or navigation. */
  careerNavLinkCount: number
  /** Structured data. */
  validJobPostingCount: number
  jobPostingMatchesVisibleTitle: boolean
  /** Detail-page evidence. */
  applyControl: boolean
  /** Mostly prose (articles, advice, press): caps the score when no job content exists. */
  proseHeavy: boolean
}

export interface PageIdentityResult {
  kind: IdentityKind
  score: number
  /** Points per family after caps. Landing pages report their own letters, see `LANDING_FAMILY_WEIGHTS`. */
  families: Record<string, number>
  strongFamilies: string[]
  /** True when the page may show the identity popup (list or landing). */
  displayAllowed: boolean
  /**
   * True when the page passes the single-job gate. The save-job prompt still needs the
   * existing detail score to reach its own threshold, and both must pass.
   */
  detailGate: boolean
  reasons: string[]
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)))
}

const CAREER_WORDS = /\b(careers?|jobs?|openings?|vacancies|hiring|open roles|search jobs|job search)\b/i

function emptyResult(reason: string): PageIdentityResult {
  return {
    kind: 'NONE',
    score: 0,
    families: {},
    strongFamilies: [],
    displayAllowed: false,
    detailGate: false,
    reasons: [reason],
  }
}

export function identifyPage(input: PageIdentityInput): PageIdentityResult {
  if (input.restricted) return emptyResult('restricted_page')
  if (input.hasCaptcha) return emptyResult('captcha_page')

  const links = Math.min(input.distinctJobLinks, LIST_MAX_COUNTED_LINKS)
  const reasons: string[] = []
  const headingText = [input.title, ...input.headings].join(' ')
  const hasCareerHeading = CAREER_WORDS.test(headingText)
  const careerHost = input.hostLooksCareers || input.knownCareerSite
  const careersSurface = careerHost || input.pathLooksCareers
  const singlePosting = input.validJobPostingCount === 1 && input.jobPostingMatchesVisibleTitle

  // ---- Single job detail -------------------------------------------------------
  const schemaDetail =
    singlePosting &&
    links < LIST_MIN_JOB_LINKS &&
    (input.applyControl || input.atsHost || input.embeddedAtsFrame || input.pathLooksCareers) &&
    (careerHost || input.pathLooksCareers || input.atsHost || input.embeddedAtsFrame)

  // ---- Landing --------------------------------------------------------------------
  // Careers host or /careers path, plus a job search or careers navigation.
  const landingFamilies = {
    A: input.pathLooksCareers ? LANDING_FAMILY_WEIGHTS.A : 0,
    B: careersSurface ? LANDING_FAMILY_WEIGHTS.B : 0,
    E: input.searchFormWithJobAndLocation ? LANDING_FAMILY_WEIGHTS.E : 0,
    I: hasCareerHeading ? LANDING_FAMILY_WEIGHTS.I : 0,
    J: input.careerNavLinkCount >= 3 ? LANDING_FAMILY_WEIGHTS.J : 0,
  }
  const landingScore = clamp(Object.values(landingFamilies).reduce((sum, v) => sum + v, 0))
  const landingStrong = Object.entries(landingFamilies)
    .filter(([, v]) => v >= STRONG_FAMILY_POINTS)
    .map(([k]) => k)
  const landingContent = landingFamilies.E > 0 || landingFamilies.J > 0
  const landingDisplay =
    landingFamilies.B > 0 &&
    landingContent &&
    landingScore >= IDENTITY_INFO_THRESHOLD &&
    landingStrong.length >= 2

  // ---- List and single-job families --------------------------------------------------
  const families: Record<IdentityFamily, number> = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, G: 0, H: 0, I: 0 }
  if (input.pathLooksCareers) families.A = IDENTITY_FAMILY_WEIGHTS.A
  if (careerHost) families.B = IDENTITY_FAMILY_WEIGHTS.B
  if (input.atsHost || input.embeddedAtsFrame) families.C = IDENTITY_FAMILY_WEIGHTS.C
  if (links >= LIST_MIN_JOB_LINKS) families.D = IDENTITY_FAMILY_WEIGHTS.D
  else if (links === 2) families.D = IDENTITY_FAMILY_WEIGHTS.D / 2
  if (input.searchFormWithJobAndLocation) families.E = IDENTITY_FAMILY_WEIGHTS.E
  const listEvidence = families.D > 0 || input.searchFormWithJobAndLocation
  if (listEvidence && input.resultCountText) families.F = IDENTITY_FAMILY_WEIGHTS.F
  if (listEvidence && input.filterControlCount >= 2) families.G = IDENTITY_FAMILY_WEIGHTS.G
  if (singlePosting && links < LIST_MIN_JOB_LINKS) families.H = IDENTITY_FAMILY_WEIGHTS.H
  if (hasCareerHeading) families.I = IDENTITY_FAMILY_WEIGHTS.I

  let score = Object.values(families).reduce((sum, v) => sum + v, 0)
  if (input.validJobPostingCount > 0 && links >= LIST_MIN_JOB_LINKS) {
    score -= 20
    reasons.push('jobposting_on_list_page')
  }

  const strongFamilies = (Object.keys(families) as IdentityFamily[]).filter(
    (key) => families[key] >= STRONG_FAMILY_POINTS,
  )

  const listGate = links >= LIST_MIN_JOB_LINKS || (input.searchFormWithJobAndLocation && (input.resultCountText || input.filterControlCount >= 2))
  const listContent = families.C >= STRONG_FAMILY_POINTS || families.D >= 15
  const listDisplay = listGate && listContent && clamp(score) >= IDENTITY_INFO_THRESHOLD && strongFamilies.length >= 2

  const atsDetail =
    (input.atsHost || input.embeddedAtsFrame) &&
    links < LIST_MIN_JOB_LINKS &&
    !listGate &&
    (input.applyControl || input.pathLooksCareers)
  const detailGate = schemaDetail || atsDetail

  if (input.proseHeavy && families.D === 0 && families.H === 0 && families.E === 0) {
    score = Math.min(score, 40)
    reasons.push('prose_page_capped')
  }
  score = clamp(score)

  let kind: IdentityKind
  if (detailGate) kind = 'JOB_DETAIL'
  else if (listGate) kind = 'JOB_LIST'
  else if (landingFamilies.B > 0 || landingFamilies.A > 0 || landingFamilies.E > 0) kind = 'CAREERS_LANDING'
  else kind = 'NONE'

  if (kind === 'CAREERS_LANDING') {
    return {
      kind,
      score: landingScore,
      families: landingFamilies,
      strongFamilies: landingStrong,
      displayAllowed: landingDisplay,
      detailGate: false,
      reasons: landingDisplay ? reasons : [...reasons, 'landing_below_display_gate'],
    }
  }

  return {
    kind,
    score,
    families,
    strongFamilies,
    displayAllowed: kind === 'JOB_LIST' ? listDisplay : false,
    detailGate,
    reasons: kind === 'NONE' ? [...reasons, 'no_recruitment_identity'] : reasons,
  }
}
