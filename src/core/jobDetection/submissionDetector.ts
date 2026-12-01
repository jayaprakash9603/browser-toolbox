import { scanConfirmationPhrases } from './confirmationRules'
import { querySelectorAllDeep } from './domAnalyzer'
import { isApplicationEndPath } from './pageRules'
import type {
  ButtonIntent,
  ConfirmationSignals,
  ExtractedIdentifiers,
  FormAnalysisResult,
  PageClassification,
} from './types'

const FINAL_SUBMIT_RE =
  /\b(submit\s+(?:your\s+|my\s+|the\s+)?application|send\s+(?:my\s+|your\s+|the\s+)?application|complete\s+(?:my\s+|your\s+|the\s+)?application|finish\s+(?:and\s+submit|(?:my\s+|your\s+|the\s+)?application)|confirm\s+and\s+apply|submit\s+and\s+apply|apply\s+and\s+submit|submit\s+now|send\s+now)\b/i

const GENERIC_SUBMIT_RE = /^(submit|confirm|finish|send|complete)$/i

const REVIEW_STEP_RE =
  /\b(review\s+(?:your\s+)?application|review\s+and\s+submit|review|preview\s+application)\b/i

const NEXT_STEP_RE =
  /\b(save\s+and\s+continue|save\s*&\s*continue|next\s+step|continue\s+application|next|continue|proceed)\b/i

const OPEN_APPLY_RE =
  /\b(apply\s+now|apply\s+today|apply\s+for\s+this\s+(?:job|role|position|opening|vacancy)|easy\s+apply|quick\s+apply|1[- ]click\s+apply|start\s+(?:your\s+|my\s+)?application|apply\s+on\s+company|apply\s+externally|^apply$)\b/i

export interface ButtonIntentContext {
  hasPriorApplicationInteraction?: boolean
  pageUrl?: string
  classification?: PageClassification
}

function pathnameFrom(url: string | undefined): string {
  if (!url) return ''
  try {
    return new URL(url).pathname
  } catch {
    return ''
  }
}

function isApplicationEndContext(
  form: FormAnalysisResult,
  context: ButtonIntentContext,
): boolean {
  if (form.wizard.isReviewStep || form.wizard.isFinalStep) return true
  if (context.classification === 'APPLICATION_REVIEW') return true
  return isApplicationEndPath(pathnameFrom(context.pageUrl))
}

const CONFIRMATION_PHRASES: ReadonlyArray<[string, RegExp]> = [
  ['Application submitted successfully', /\bapplication\s+(?:was\s+|has\s+been\s+)?submitted(?:\s+successfully)?\b/i],
  ['Thank you for applying', /\bthank(?:s|\s+you)\s+for\s+(?:applying|your\s+application|submitting\s+your\s+application)\b/i],
  ['Your application has been received', /\b(?:your\s+)?application\s+(?:has\s+been|was)\s+received\b/i],
  ['Your application is complete', /\byour\s+application\s+is\s+complete\b/i],
  ['We have received your application', /\bwe(?:'ve|\s+have)?\s+received\s+your\s+application\b/i],
  ['Successfully applied', /\bsuccessfully\s+applied\b/i],
  ['Application confirmation', /\bapplication\s+confirmation\b/i],
  ['Application sent', /\byour\s+application\s+(?:was|has\s+been)\s+sent\b/i],
  ['You have applied', /\byou(?:'ve|\s+have)\s+(?:already\s+)?applied(?:\s+for\s+this\s+(?:job|role|position))?\b/i],
]

const CONFIRMATION_URL_RE =
  /\/(confirmation|thank[-_]?you|thanks|submitted|application[-_]?complete|apply[-_]?success|success)(\/|$|[?#])|[?&](?:applied|submitted|confirmation)=true/i

const FAILURE_PHRASES: ReadonlyArray<[string, RegExp]> = [
  ['Submission error', /\b(?:application|submission)\s+(?:failed|could\s+not\s+be\s+(?:submitted|processed))\b/i],
  ['Session expired', /\bsession\s+(?:has\s+)?expired\b/i],
  ['Technical error', /\b(?:unable\s+to\s+submit|error\s+submitting\s+your\s+application|please\s+try\s+again\s+later)\b/i],
]

const APPLIED_BUTTON_FLIP_RE = /^(applied|application\s+sent|application\s+submitted)(\s+\d+[mhd]\s+ago)?$/i

const ID_PATTERNS: ReadonlyArray<[keyof ExtractedIdentifiers, RegExp]> = [
  ['applicationId', /\b(?:application\s*(?:id|no\.?|number|#)|app\s*id)\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9._-]{2,36})\b/i],
  ['candidateId', /\b(?:candidate\s*(?:id|no\.?|number|#))\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9._-]{2,36})\b/i],
  ['submissionId', /\b(?:submission\s*(?:id|no\.?|number|#))\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9._-]{2,36})\b/i],
  ['referenceNumber', /\b(?:reference\s*(?:id|no\.?|number|#)|confirmation\s*(?:code|id|no\.?|number|#))\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9._-]{2,36})\b/i],
  ['requisitionId', /\b(?:requisition\s*(?:id|no\.?|number|#)|req\.?\s*(?:id|no\.?|#))\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9._-]{2,36})\b/i],
  ['jobId', /\b(?:job\s*(?:id|no\.?|number|#)|opening\s*id)\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9._-]{2,36})\b/i],
]

export function extractButtonText(el: Element): string {
  const raw =
    (el instanceof HTMLInputElement ? el.value : el.textContent) ||
    el.getAttribute('aria-label') ||
    el.getAttribute('title') ||
    ''
  return raw.replace(/\s+/g, ' ').trim().slice(0, 100)
}

export function classifyButtonIntent(
  el: Element,
  form: FormAnalysisResult,
  context: boolean | ButtonIntentContext = false,
): ButtonIntent {
  const ctx: ButtonIntentContext =
    typeof context === 'boolean' ? { hasPriorApplicationInteraction: context } : context
  const hasPriorApplicationInteraction = Boolean(ctx.hasPriorApplicationInteraction)
  const text = extractButtonText(el)
  if (!text) return 'NONE'

  const isSubmitControl =
    (el instanceof HTMLButtonElement && el.type === 'submit') ||
    (el instanceof HTMLInputElement && el.type === 'submit') ||
    el.getAttribute('data-automation-id')?.toLowerCase().includes('submit') === true

  const insideForm = Boolean(el.closest('form, [role="dialog"], [class*="apply-modal"], [class*="application-form"]'))

  if (FINAL_SUBMIT_RE.test(text)) {
    return 'FINAL_SUBMIT'
  }

  if (REVIEW_STEP_RE.test(text)) {
    return form.wizard.isReviewStep && /submit/i.test(text) ? 'FINAL_SUBMIT' : 'REVIEW_STEP'
  }

  if (NEXT_STEP_RE.test(text)) {
    return 'NEXT_STEP'
  }

  // Generic "Submit" / "Confirm" / "Finish" is FINAL_SUBMIT only when tied to a job application form
  if (GENERIC_SUBMIT_RE.test(text)) {
    if (
      isApplicationEndContext(form, ctx) ||
      ((insideForm || isSubmitControl) &&
        (form.hasApplicationForm ||
          form.populatedFields >= 1 ||
          form.resume.uploaded ||
          form.wizard.isFinalStep ||
          hasPriorApplicationInteraction))
    ) {
      return 'FINAL_SUBMIT'
    }
    return 'NONE'
  }

  // "Apply" / "Apply Now" — final submit on a review/last step; otherwise opens the flow
  if (OPEN_APPLY_RE.test(text)) {
    if (el instanceof HTMLAnchorElement && el.target === '_blank') {
      return 'OPEN_APPLY'
    }
    if (isApplicationEndContext(form, ctx)) {
      return 'FINAL_SUBMIT'
    }
    if (
      insideForm &&
      (form.populatedFields >= 2 || form.resume.uploaded || form.wizard.isFinalStep)
    ) {
      return 'FINAL_SUBMIT'
    }
    return 'OPEN_APPLY'
  }

  // Native submit button inside an active application form with meaningful completion
  if (
    isSubmitControl &&
    insideForm &&
    form.hasApplicationForm &&
    (form.candidateFieldsPopulated >= 2 || form.resume.uploaded || form.wizard.isFinalStep)
  ) {
    return 'FINAL_SUBMIT'
  }

  return 'NONE'
}

export function extractIdentifiersFromText(text: string): ExtractedIdentifiers {
  const out: ExtractedIdentifiers = {
    applicationId: null,
    candidateId: null,
    submissionId: null,
    referenceNumber: null,
    requisitionId: null,
    jobId: null,
  }
  const falseValues = new Set(['is', 'the', 'your', 'for', 'and', 'not', 'required', 'number', 'code'])
  for (const [field, regex] of ID_PATTERNS) {
    const m = regex.exec(text)
    if (m?.[1] && !falseValues.has(m[1].toLowerCase())) {
      out[field] = m[1]
    }
  }
  return out
}

function scanTextForConfirmation(text: string): string[] {
  // Phase 7: phrases inside profile/resume/alert/draft/account context are excluded (Module 9.2).
  return scanConfirmationPhrases(text, CONFIRMATION_PHRASES).matched
}

function scanTextForFailure(text: string): string | null {
  for (const [label, regex] of FAILURE_PHRASES) {
    if (regex.test(text)) return label
  }
  return null
}

export function detectConfirmationSignals(
  doc: Document,
  pageUrl: string,
  hadSubmissionAttempt: boolean,
): ConfirmationSignals {
  const matchedPhrases = new Set<string>()
  let surface: ConfirmationSignals['surface'] = 'none'
  let failureReason: string | null = null

  // 1. Check modals / dialogs and toasts / alerts first (most specific)
  const overlays = querySelectorAllDeep<HTMLElement>(
    doc,
    '[role="dialog"], [role="alertdialog"], [role="alert"], [role="status"], [class*="toast"], [class*="snackbar"], [class*="modal"], [class*="confirmation"], [data-automation-id*="confirmation"]',
    40,
  )
  let overlayTextCombined = ''
  for (const el of overlays) {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (!text || text.length > 2500) continue
    overlayTextCombined += ` ${text}`
    const hits = scanTextForConfirmation(text)
    if (hits.length > 0) {
      hits.forEach((h) => matchedPhrases.add(h))
      const role = el.getAttribute('role') || ''
      if (role === 'alert' || role === 'status' || /toast|snackbar/i.test(el.className || '')) {
        surface = 'toast'
      } else {
        surface = 'modal'
      }
    }
    if (!failureReason) {
      const fail = scanTextForFailure(text)
      if (fail) failureReason = fail
    }
  }

  // 2. Check headings (h1, h2, h3) for confirmation page
  const headingText = [...doc.querySelectorAll('h1, h2, h3')]
    .map((h) => (h.textContent || '').replace(/\s+/g, ' ').trim())
    .join(' | ')
  const headingHits = scanTextForConfirmation(headingText)
  if (headingHits.length > 0) {
    headingHits.forEach((h) => matchedPhrases.add(h))
    if (surface === 'none') surface = 'heading'
  }

  // 3. Check inline main content
  const mainText = (doc.querySelector('main')?.textContent || doc.body?.textContent || '')
    .replace(/\s+/g, ' ')
    .slice(0, 12_000)
  const inlineHits = scanTextForConfirmation(mainText)
  if (inlineHits.length > 0) {
    inlineHits.forEach((h) => matchedPhrases.add(h))
    if (surface === 'none') surface = 'inline'
  }
  if (!failureReason) {
    failureReason = scanTextForFailure(mainText.slice(0, 4000))
  }

  // 4. Check URL confirmation patterns
  const urlMatches = CONFIRMATION_URL_RE.test(pageUrl)
  if (urlMatches && surface === 'none') {
    surface = 'url'
  }

  // 5. Check "Applied" button flip (LinkedIn / Naukri / Indeed post-submit state)
  if (hadSubmissionAttempt && surface === 'none') {
    const buttons = querySelectorAllDeep<HTMLElement>(doc, 'button, [role="button"], [class*="applied"]', 60)
    for (const btn of buttons) {
      const label = extractButtonText(btn)
      if (APPLIED_BUTTON_FLIP_RE.test(label)) {
        matchedPhrases.add(label)
        surface = 'button_flip'
        break
      }
    }
  }

  const identifiers = extractIdentifiersFromText(`${overlayTextCombined} ${mainText.slice(0, 6000)}`)
  const hasAnyReferenceId = Boolean(
    identifiers.applicationId || identifiers.submissionId || identifiers.referenceNumber || identifiers.candidateId,
  )

  const phrases = [...matchedPhrases]
  const detected = phrases.length > 0 || (urlMatches && (hadSubmissionAttempt || hasAnyReferenceId))
  const strong = Boolean(
    (phrases.length > 0 && !failureReason) ||
      (urlMatches && hasAnyReferenceId && !failureReason) ||
      (surface === 'button_flip' && hadSubmissionAttempt && !failureReason),
  )

  return {
    detected,
    strong,
    matchedPhrases: phrases,
    surface,
    failureDetected: Boolean(failureReason && !strong),
    failureReason: strong ? null : failureReason,
    identifiers,
  }
}
