/**
 * Phase 5 — Apply-button dictionary and destination context (Module 6).
 *
 * Labels are sorted into three groups:
 * - explicit: safe on their own ("Apply now", "Easy Apply").
 * - ambiguous: only meaningful with context ("Get Started", "I'm Interested",
 *   "Join Our Talent Community"). They count as an Apply only when the page is a
 *   job detail page and the control leads to an application path or an
 *   external applicant system.
 * - negative: controls that contain "apply" but are not job applications
 *   ("Apply filters", "Apply coupon", "Apply for job alerts").
 *
 * Nothing here clicks anything. A classification only says what the control is.
 */

export type ApplyIntent = 'APPLY_CONFIRMED' | 'APPLY_AMBIGUOUS' | 'NOT_APPLY'
export type ApplyDestination = 'apply_path' | 'external' | 'same_page' | 'unknown'

export interface ApplyCandidate {
  text: string
  visible: boolean
  enabled: boolean
  /** The control sits inside a job detail container, not a search/listing card. */
  insideJobDetail: boolean
  /** The current page is classified as a job detail page. */
  pageIsDetail: boolean
  destination: ApplyDestination
  /** Portal-specific labels from the portal config (exact, normalized). */
  portalLabels?: readonly string[]
}

export interface ApplyDecision {
  intent: ApplyIntent
  reason: string
}

const EXPLICIT_APPLY: readonly RegExp[] = [
  /^apply$/,
  /^apply now$/,
  /^apply today$/,
  /^apply here$/,
  /^apply online$/,
  /^apply internally$/,
  /^apply (?:for|to) (?:this|the) (?:job|role|position|opening|vacancy|opportunity)$/,
  /^easy apply$/,
  /^quick apply$/,
  /^1[- ]click apply$/,
  /^one[- ]click apply$/,
  /^start (?:your |my )?application$/,
  /^continue (?:your |my )?application$/,
  /^resume (?:your |my )?application$/,
  /^apply (?:on|at|via) (?:the )?(?:company|employer)(?:'s)? (?:site|website|career site|careers page)$/,
  /^apply (?:on|via) company (?:site|website)$/,
  /^apply externally$/,
  /^external apply$/,
  /^submit (?:my |your |the )?application$/,
  /^send (?:my |your |the )?application$/,
  /^complete (?:my |your |the )?application$/,
  /^finish (?:my |your |the )?application$/,
  /^confirm (?:and|&) apply$/,
  /^submit (?:and|&) apply$/,
  /^apply (?:and|&) submit$/,
  /^i want to apply$/,
  /^apply for this role$/,
]

const AMBIGUOUS_APPLY: readonly RegExp[] = [
  /^get started$/,
  /^i(?:'| a)?m interested$/,
  /^interested$/,
  /^express interest$/,
  /^join (?:our|the) talent community$/,
  /^join us$/,
  /^sign up$/,
  /^register$/,
  /^be considered$/,
  /^submit interest$/,
]

/** Contains-"apply" labels that are not job applications. */
const NEGATIVE_APPLY: readonly RegExp[] = [
  /\bapply (?:the |these |your )?(?:filters?|changes|sort|coupon|promo|code|discount)\b/,
  /\bapply for (?:job )?alerts?\b/,
  /\bclear (?:all )?filters?\b/,
  /\bsave job\b/,
  /\bunsubscribe\b/,
]

export function normalizeApplyLabel(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/[→›»>]+/g, ' ')
    .replace(/[.!…]+$/g, '')
    .trim()
    .toLowerCase()
    .slice(0, 80)
}

export function classifyApplyCandidate(candidate: ApplyCandidate): ApplyDecision {
  if (!candidate.visible) return { intent: 'NOT_APPLY', reason: 'not_visible' }
  if (!candidate.enabled) return { intent: 'NOT_APPLY', reason: 'disabled' }

  const label = normalizeApplyLabel(candidate.text)
  if (!label) return { intent: 'NOT_APPLY', reason: 'empty_label' }
  if (NEGATIVE_APPLY.some((re) => re.test(label))) return { intent: 'NOT_APPLY', reason: 'negative_label' }

  if (candidate.portalLabels?.some((p) => normalizeApplyLabel(p) === label)) {
    return contextOrConfirm(candidate, 'portal_label')
  }
  if (EXPLICIT_APPLY.some((re) => re.test(label))) {
    return candidate.destination === 'same_page' && !candidate.pageIsDetail
      ? { intent: 'NOT_APPLY', reason: 'apply_on_listing_card' }
      : { intent: 'APPLY_CONFIRMED', reason: 'explicit_label' }
  }
  if (AMBIGUOUS_APPLY.some((re) => re.test(label))) {
    return contextOrConfirm(candidate, 'ambiguous_label')
  }
  return { intent: 'NOT_APPLY', reason: 'no_apply_label' }
}

function contextOrConfirm(candidate: ApplyCandidate, reason: string): ApplyDecision {
  const contextual =
    candidate.pageIsDetail &&
    candidate.insideJobDetail &&
    (candidate.destination === 'apply_path' || candidate.destination === 'external')
  if (contextual) return { intent: 'APPLY_CONFIRMED', reason: `${reason}_with_context` }
  return { intent: 'APPLY_AMBIGUOUS', reason: `${reason}_needs_context` }
}

const APPLY_PATH_RE = /(^|\/)(apply|application|applications|candidate|candidates|submit|start-application)(\/|$|\?|#|-)/i

/** Where the control leads, relative to the page it is on. */
const JOB_DETAIL_CONTAINER_RE = /(job[-_ ]?(detail|posting|description)|posting[-_ ]?content|requisition)/i

export function isInsideJobDetailContainer(el: Element | null): boolean {
  let node: Element | null = el
  let depth = 0
  while (node && depth < 8) {
    const idClass = `${node.id} ${node.className}`
    if (JOB_DETAIL_CONTAINER_RE.test(idClass)) return true
    if (node.getAttribute('data-job-id') || node.getAttribute('itemtype')?.includes('JobPosting')) return true
    node = node.parentElement
    depth += 1
  }
  return false
}

export function classifyApplyDestination(href: string | null | undefined, pageUrl: string): ApplyDestination {
  if (!href || href.trim() === '' || href.trim().startsWith('#') || href.trim().startsWith('javascript:')) {
    return 'same_page'
  }
  let target: URL
  let page: URL
  try {
    page = new URL(pageUrl)
    target = new URL(href, pageUrl)
  } catch {
    return 'unknown'
  }
  if (target.hostname !== page.hostname) return 'external'
  if (APPLY_PATH_RE.test(target.pathname) || /[?&](apply|application)=/i.test(target.search)) return 'apply_path'
  return target.href === page.href ? 'same_page' : 'unknown'
}

/** Clicking Apply on a posting starts the session; it never marks the job applied (Module 6). */
export function applyClickEffect(decision: ApplyDecision): {
  progressState: 'APPLICATION_STARTED' | null
  changesJobStatus: false
} {
  return {
    progressState: decision.intent === 'APPLY_CONFIRMED' ? 'APPLICATION_STARTED' : null,
    changesJobStatus: false,
  }
}

/** Job-identity % at or above this, plus a final Apply/Submit click, auto-saves as applied. */
export const AUTO_MARK_APPLIED_IDENTITY_MIN = 70

/**
 * True when the user clicked a final apply/submit control and the posting is
 * identified strongly enough to record it as applied without waiting for a
 * confirmation page.
 */
export function shouldAutoMarkApplied(input: {
  buttonIntent: 'OPEN_APPLY' | 'NEXT_STEP' | 'REVIEW_STEP' | 'FINAL_SUBMIT' | 'NONE'
  jobIdentityConfidence: number
  title: string | null | undefined
}): boolean {
  if (input.buttonIntent !== 'FINAL_SUBMIT') return false
  if (input.jobIdentityConfidence < AUTO_MARK_APPLIED_IDENTITY_MIN) return false
  const title = input.title?.replace(/\s+/g, ' ').trim() ?? ''
  return title.length >= 3
}
