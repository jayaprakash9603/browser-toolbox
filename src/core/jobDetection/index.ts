import { analyzeApplicationForms, analyzeSemanticSignals } from './domAnalyzer'
import { collectPageDetectionInput, detectPageType } from './pageDetector'
import { detectPageIdentity } from './pageIdentityDom'
import { isDomainBlocked, matchJobPortal } from './portals'
import { isApplicationEndPath } from './pageRules'
import { detectReviewPage } from './reviewDetector'
import { classifyPageDeterministic, computeConfidence } from './scoring'
import { detectConfirmationSignals } from './submissionDetector'
import { extractJobData } from './jobExtraction'
import {
  DEFAULT_DETECTION_SETTINGS,
  type DetectionSettings,
  type PageAnalysisSnapshot,
  type SanitizedAiPagePayload,
} from './types'

export * from './types'
export * from './portals'
export * from './structuredData'
export * from './extractionDetails'
export * from './jobExtraction'
export * from './extractionFallback'
export * from './domAnalyzer'
export * from './submissionDetector'
export * from './scoring'
export * from './stateMachine'
export * from './storage'
export * from './portalRegistry'
export * from './scanScheduler'
export * from './pageRules'
export * from './pageDetector'

export function analyzeDocument(
  doc: Document,
  pageUrl: string,
  options?: {
    settings?: Partial<DetectionSettings>
    submissionInteracted?: boolean
  },
): PageAnalysisSnapshot {
  const settings: DetectionSettings = {
    ...DEFAULT_DETECTION_SETTINGS,
    ...(options?.settings ?? {}),
    weights: {
      ...DEFAULT_DETECTION_SETTINGS.weights,
      ...(options?.settings?.weights ?? {}),
    },
  }

  const portal = matchJobPortal(pageUrl, settings.customPortals, doc)
  const blocked = isDomainBlocked(pageUrl, settings.blockedDomains)
  if (blocked) {
    const emptyForm = analyzeApplicationForms(doc, pageUrl)
    const emptyJob = extractJobData(doc, pageUrl, portal)
    const emptySemantic = analyzeSemanticSignals(doc, pageUrl)
    const emptyConf = detectConfirmationSignals(doc, pageUrl, false)
    const zeroConfidence = computeConfidence({
      portal: { ...portal, matched: false, isKnownPortal: false, isAts: false, isCareerPath: false, score: 0 },
      job: emptyJob,
      form: { ...emptyForm, hasApplicationForm: false },
      semantic: emptySemantic,
      confirmation: { ...emptyConf, detected: false, strong: false },
      submissionInteracted: false,
      weights: settings.weights,
    })
    return {
      url: pageUrl,
      pageTitle: doc.title.trim(),
      portal: { ...portal, matched: false, score: 0 },
      job: emptyJob,
      form: emptyForm,
      semantic: emptySemantic,
      confirmation: emptyConf,
      classification: 'NOT_JOB_RELATED',
      confidence: zeroConfidence,
      needsAiClassification: false,
      isCandidateJobPage: false,
    }
  }

  const submissionInteracted = Boolean(options?.submissionInteracted)
  const job = extractJobData(doc, pageUrl, portal)
  const form = analyzeApplicationForms(doc, pageUrl)
  const semantic = analyzeSemanticSignals(doc, pageUrl)
  const confirmation = detectConfirmationSignals(doc, pageUrl, submissionInteracted)

  const scoringInputs = {
    portal,
    job,
    form,
    semantic,
    confirmation,
    submissionInteracted,
    weights: settings.weights,
  }
  const confidence = computeConfidence(scoringInputs)
  const { classification, needsAi, isCandidateJobPage } = classifyPageDeterministic(
    scoringInputs,
    confidence,
  )
  const pageDetection = detectPageType(
    collectPageDetectionInput(doc, pageUrl, { portal, job, form, semantic }),
  )
  const pageIdentity = detectPageIdentity(doc, pageUrl, { atsHost: Boolean(portal.isAts) })
  const applicationClass =
    classification === 'JOB_APPLICATION_FORM' ||
    classification === 'APPLICATION_REVIEW' ||
    classification === 'APPLICATION_SUCCESS' ||
    classification === 'APPLICATION_FAILURE'
  let resolvedClassification = classification
  let resolvedCandidate = isCandidateJobPage
  // Search/filter fields on a list are not an application form.
  if (pageDetection.pageType === 'JOB_LISTING' || pageDetection.pageType === 'JOB_LISTING_EMPTY') {
    resolvedClassification = 'JOB_LISTING'
    resolvedCandidate = true
  } else if (!applicationClass && pageDetection.pageType === 'JOB_DETAIL' && pageDetection.popupAction === 'SHOW_SAVE_JOB_PROMPT') {
    resolvedClassification = 'JOB_DETAILS'
    resolvedCandidate = true
  } else if (!applicationClass && pageDetection.pageType === 'RECRUITMENT_NON_JOB') {
    resolvedClassification = 'NOT_JOB_RELATED'
    resolvedCandidate = false
  }
  if (
    pageDetection.pageType !== 'RECRUITMENT_NON_JOB' &&
    pageDetection.pageType !== 'IGNORED' &&
    (pageIdentity.displayAllowed || pageIdentity.detailGate)
  ) {
    resolvedCandidate = true
  }
  if (
    pageIdentity.displayAllowed &&
    (pageIdentity.kind === 'JOB_LIST' || pageIdentity.kind === 'CAREERS_LANDING') &&
    resolvedClassification === 'JOB_APPLICATION_FORM'
  ) {
    resolvedClassification = 'JOB_LISTING'
  }

  try {
    const pathname = new URL(pageUrl).pathname
    const headings = Array.from(doc.querySelectorAll('h1,h2,h3'))
      .map((el) => (el.textContent ?? '').trim())
      .filter(Boolean)
      .slice(0, 12)
    const buttons = Array.from(doc.querySelectorAll('button,a,[role="button"]'))
      .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 40)
    const review = detectReviewPage({
      pathname,
      headings,
      bodyText: (doc.body?.innerText ?? '').slice(0, 4000),
      buttonLabels: buttons,
      editableFieldCount: form.totalFields,
    })
    if (
      (isApplicationEndPath(pathname) || review.kind !== 'NONE') &&
      resolvedClassification !== 'APPLICATION_SUCCESS' &&
      resolvedClassification !== 'APPLICATION_FAILURE'
    ) {
      resolvedClassification = 'APPLICATION_REVIEW'
      resolvedCandidate = true
    }
  } catch {
    /* ignore invalid URLs */
  }

  return {
    url: pageUrl,
    pageTitle: doc.title.trim(),
    portal,
    job,
    form,
    semantic,
    confirmation,
    classification: resolvedClassification,
    confidence,
    needsAiClassification: needsAi && settings.aiClassificationEnabled,
    isCandidateJobPage: resolvedCandidate,
    pageDetection,
    pageIdentity,
  }
}

/**
 * Builds a strictly sanitized payload for Ollama page classification:
 * headings, button labels, value-free field metadata, and a short scrubbed text excerpt.
 * Never includes passwords, tokens, email addresses, phone numbers, or form values.
 */
export function buildSanitizedAiPayload(
  doc: Document,
  snapshot: PageAnalysisSnapshot,
): SanitizedAiPagePayload {
  let host = ''
  let path = ''
  try {
    const parsed = new URL(snapshot.url)
    host = parsed.hostname
    path = parsed.pathname
  } catch {
    /* ignore */
  }

  const headings = [...doc.querySelectorAll('h1, h2, h3')]
    .map((h) => (h.textContent || '').replace(/\s+/g, ' ').trim())
    .filter((text) => text.length >= 2 && text.length <= 160)
    .slice(0, 12)

  const buttonLabels = [...doc.querySelectorAll('button, [role="button"], input[type="submit"]')]
    .map((b) => ((b instanceof HTMLInputElement ? b.value : b.textContent) || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim())
    .filter((text) => text.length >= 2 && text.length <= 60)
    .slice(0, 16)

  // Scrub emails, phones, and long token-like strings from text excerpt
  const rawSnippet = (doc.querySelector('main')?.textContent || doc.body?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2000)
  const scrubbedSnippet = rawSnippet
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[redacted-number]')
    .replace(/\b(?:Bearer\s+[A-Za-z0-9._-]{16,}|eyJ[A-Za-z0-9._-]{16,})\b/g, '[redacted-token]')

  return {
    url: snapshot.portal.canonicalUrl,
    host,
    path,
    pageTitle: snapshot.pageTitle.slice(0, 180),
    portalHint: snapshot.portal.portalName,
    headings,
    buttonLabels,
    fieldLabels: snapshot.form.fields.slice(0, 25).map((f) => ({
      category: f.category,
      label: f.label.slice(0, 80),
      fieldType: f.fieldType,
      required: f.required,
      populated: f.populated,
    })),
    snippet: scrubbedSnippet,
    deterministicClassification: snapshot.classification,
    deterministicScores: {
      portal: snapshot.confidence.portalConfidence,
      jobIdentity: snapshot.confidence.jobIdentityConfidence,
      intent: snapshot.confidence.intentConfidence,
      submission: snapshot.confidence.submissionConfidence,
    },
  }
}
export * from './savePrompt'
export * from './applyRules'
export * from './confirmationRules'
export * from './formCompletion'
export * from './eventQueue'
export * from './diagnostics'
export * from './privacyControls'
export * from './chainStages'
export * from './sessionChain'
export * from './confidenceEngine'
export * from './descriptionSections'
export * from './sessionPersistence'
export * from './semanticFieldDictionary'
export * from './fieldTracker'
export * from './multiStepTracker'
export * from './reviewDetector'
export * from './submissionEvents'
export * from './gmailLinks'
export * from './pageIdentity'
export * from './knownCareerSites'
export * from './detectLog'
