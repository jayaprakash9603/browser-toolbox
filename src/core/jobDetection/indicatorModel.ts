/**
 * View-model for the in-page Job Assistant toast.
 * Listing pages never surface a save prompt; they are ingested silently.
 */
import { isApplicationEndPath } from './pageRules'
import {
  decideSavePromptView,
  emptySavePromptState,
  formatDetectedJobCopy,
  isSavedJobUrl,
  type SavePromptState,
  usableDetectedTitle,
} from './savePrompt'
import type { ApplicationSessionState, PageAnalysisSnapshot } from './types'

function isActiveApplicationSurface(snapshot: PageAnalysisSnapshot): boolean {
  const kind = snapshot.pageIdentity?.kind
  if (kind === 'JOB_LIST' || kind === 'CAREERS_LANDING') return false
  const classification = snapshot.classification
  if (classification === 'APPLICATION_REVIEW' || classification === 'JOB_APPLICATION_FORM') return true
  try {
    return isApplicationEndPath(new URL(snapshot.url).pathname)
  } catch {
    return false
  }
}

/**
 * Tracking popups only show on a job application surface. Matching name/location/search
 * fields on a profile or generic site is not enough, even when those fields are filled.
 */
function identityAllowsTracking(snapshot: PageAnalysisSnapshot, session: ApplicationSessionState): boolean {
  if (
    snapshot.classification === 'JOB_APPLICATION_FORM' ||
    snapshot.classification === 'APPLICATION_REVIEW'
  ) {
    return true
  }
  if (session.resumeUploaded && snapshot.portal.matched) return true
  const identity = snapshot.pageIdentity
  if (identity?.detailGate && (session.maxPopulatedFields > 0 || session.resumeUploaded)) return true
  return false
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return 'Job page'
  }
}

export type IndicatorTone = 'neutral' | 'progress' | 'watching' | 'success' | 'warning' | 'error'
export type SaveJobUiStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface IndicatorViewModel {
  visible: boolean
  tone: IndicatorTone
  state: ApplicationSessionState['state']
  headline: string
  subtitle: string
  detail?: string
  confidence?: number
  progressPercent?: number
  applicationId?: string | null
  showSaveJob?: boolean
  showConfirmPrompt?: boolean
  showOpenPanel?: boolean
  queuedOffline?: boolean
  saveStatus?: SaveJobUiStatus
  saveError?: string | null
  statusMessage?: string
}

export interface IndicatorModelOptions {
  showIndicator: boolean
  promptOnWeakSignal: boolean
  trackedApplicationId: string | null
  weakPromptActive: boolean
  queuedOffline: boolean
  isTopFrame?: boolean
  saveStatus?: SaveJobUiStatus
  saveError?: string | null
  promptEnabled?: boolean
  now?: number
  promptState?: SavePromptState
}

const hidden = (state: ApplicationSessionState['state']): IndicatorViewModel => ({
  visible: false,
  tone: 'neutral',
  state,
  headline: '',
  subtitle: '',
})

export function buildJobDetectorIndicatorModel(
  session: ApplicationSessionState,
  snapshot: PageAnalysisSnapshot,
  opts: IndicatorModelOptions,
): IndicatorViewModel {
  const isTopFrame = opts.isTopFrame ?? true
  if (!isTopFrame || !opts.showIndicator) return hidden(session.state)

  const copy = formatDetectedJobCopy(session.job, snapshot.portal.portalName)
  const saveStatus = opts.saveStatus ?? 'idle'

  if (session.state === 'CONFIRMED' || session.state === 'APPLICATION_SUBMITTED') {
    const refId =
      session.confirmation.identifiers.applicationId ||
      session.confirmation.identifiers.referenceNumber ||
      session.confirmation.identifiers.requisitionId
    const role = copy.headline || 'Application'
    const company = copy.company || 'Job Portal'
    return {
      visible: true,
      tone: 'success',
      state: session.state,
      headline: session.state === 'CONFIRMED' ? 'Application submitted' : 'Application submitted',
      subtitle: `${role} · ${company}`,
      detail: refId
        ? `Reference ${refId}${session.resumeUploaded ? ' · Resume detected' : ''}`
        : session.resumeUploaded
          ? `Resume: ${session.resumeFileName ?? 'Attached'}`
          : 'Synced to Job Assistant',
      confidence: snapshot.confidence.submissionConfidence || snapshot.confidence.overallScore,
      progressPercent: 100,
      applicationId: opts.trackedApplicationId,
      showOpenPanel: true,
      queuedOffline: opts.queuedOffline,
    }
  }

  if (opts.weakPromptActive && opts.promptOnWeakSignal) {
    return {
      visible: true,
      tone: 'warning',
      state: session.state,
      headline: 'Did you submit this application?',
      subtitle: [copy.headline, copy.company].filter(Boolean).join(' · ') || 'Job application',
      detail: 'Submit was clicked, but no confirmation appeared yet.',
      confidence: snapshot.confidence.submissionConfidence || snapshot.confidence.overallScore,
      showConfirmPrompt: true,
      queuedOffline: opts.queuedOffline,
    }
  }

  if (session.state === 'APPLICATION_FAILURE') {
    return {
      visible: true,
      tone: 'error',
      state: session.state,
      headline: 'Submission error detected',
      subtitle: [copy.headline, copy.company].filter(Boolean).join(' · ') || 'Job application',
      detail: snapshot.form.validationErrorSummary || session.confirmation.failureReason || 'Fix form errors and retry.',
      confidence: snapshot.confidence.overallScore,
      queuedOffline: opts.queuedOffline,
    }
  }

  if (session.state === 'SUBMISSION_ATTEMPTED' || session.state === 'CONFIRMATION_PENDING') {
    return {
      visible: true,
      tone: 'watching',
      state: session.state,
      headline: 'Watching for confirmation',
      subtitle: [copy.headline, copy.company].filter(Boolean).join(' · ') || 'Job application',
      detail: 'Looking for a confirmation, redirect, or reference ID…',
      confidence: snapshot.confidence.submissionConfidence || snapshot.confidence.overallScore,
      progressPercent: 85,
      queuedOffline: opts.queuedOffline,
    }
  }

  if (
    session.state === 'APPLICATION_STARTED' ||
    session.state === 'FORM_IN_PROGRESS' ||
    session.state === 'RESUME_UPLOADED' ||
    session.state === 'FORM_COMPLETED'
  ) {
    if (!identityAllowsTracking(snapshot, session)) return hidden(session.state)
    const total = Math.max(1, snapshot.form.totalFields)
    const populated = Math.max(session.maxPopulatedFields, snapshot.form.populatedFields)
    const pct = Math.min(82, Math.round((populated / total) * 70) + (session.resumeUploaded ? 15 : 0))
    const parts: string[] = []
    if (snapshot.form.wizard.currentStep && snapshot.form.wizard.totalSteps) {
      parts.push(`Step ${snapshot.form.wizard.currentStep}/${snapshot.form.wizard.totalSteps}`)
    }
    parts.push(`${populated}/${total} fields`)
    if (session.resumeUploaded) parts.push(`Resume: ${session.resumeFileName ?? 'Uploaded'}`)
    return {
      visible: true,
      tone: 'progress',
      state: session.state,
      headline: session.state === 'FORM_COMPLETED' ? 'Ready to submit' : 'Tracking active',
      subtitle: [copy.headline, copy.company].filter(Boolean).join(' · ') || 'Job application',
      detail: parts.join(' · '),
      confidence: snapshot.confidence.intentConfidence,
      progressPercent: pct,
      queuedOffline: opts.queuedOffline,
    }
  }

  const popupAction = snapshot.pageDetection?.popupAction ?? 'NONE'
  const promptState = opts.promptState ?? emptySavePromptState()
  const canonicalUrl = snapshot.portal.canonicalUrl || snapshot.url
  const promptView = decideSavePromptView({
    enabled: opts.promptEnabled ?? opts.showIndicator,
    popupAction,
    canonicalUrl,
    state: promptState,
    now: opts.now ?? Date.now(),
  })

  if (isActiveApplicationSurface(snapshot)) {
    return hidden(session.state)
  }

  const identity = snapshot.pageIdentity
  if (identity && identity.displayAllowed && (identity.kind === 'JOB_LIST' || identity.kind === 'CAREERS_LANDING')) {
    const isLanding = identity.kind === 'CAREERS_LANDING'
    return {
      visible: true,
      tone: 'neutral',
      state: session.state,
      headline: isLanding ? 'Careers page detected' : 'Job list detected',
      subtitle: snapshot.portal.portalName || safeHostname(snapshot.url),
      detail: `Confidence ${identity.score}%`,
      confidence: identity.score,
      queuedOffline: opts.queuedOffline,
    }
  }

  if (identity?.detailGate && isSavedJobUrl(promptState, canonicalUrl)) {
    return hidden(session.state)
  }

  if (identity?.detailGate && promptView.kind !== 'SAVE_PROMPT') {
    const title = usableDetectedTitle(session.job.jobTitle)
    return {
      visible: true,
      tone: 'neutral',
      state: session.state,
      headline: title ? `Job detected · ${title}` : 'Job detected',
      subtitle: copy.company || snapshot.portal.portalName || safeHostname(snapshot.url),
      detail: copy.facts || `Confidence ${identity.score}%`,
      confidence: snapshot.confidence.jobIdentityConfidence || identity.score,
      queuedOffline: opts.queuedOffline,
    }
  }

  if (promptView.kind === 'LISTING_NOTICE') {
    return hidden(session.state)
  }

  if (
    promptView.kind === 'SAVE_PROMPT' &&
    identity &&
    (identity.kind === 'JOB_LIST' || identity.kind === 'CAREERS_LANDING')
  ) {
    return hidden(session.state)
  }

  if (promptView.kind === 'SAVE_PROMPT' && usableDetectedTitle(session.job.jobTitle)) {
    const saved = saveStatus === 'saved'
    const error = saveStatus === 'error'
    return {
      visible: true,
      tone: saved ? 'success' : error ? 'error' : 'neutral',
      state: session.state,
      headline: copy.headline ? `Job detected · ${copy.headline}` : 'Job detected',
      subtitle: copy.company || snapshot.portal.portalName || 'Company',
      detail: error
        ? opts.saveError || 'Could not save this job. Try again.'
        : saved
          ? 'Saved to Job Assistant.'
          : copy.facts || 'Save this role to track it in Job Assistant.',
      confidence: snapshot.confidence.jobIdentityConfidence,
      showSaveJob: !saved,
      queuedOffline: opts.queuedOffline,
      saveStatus,
      saveError: opts.saveError ?? null,
      statusMessage: saved ? 'Saved to Job Assistant.' : error ? opts.saveError || 'Save failed' : undefined,
    }
  }

  return hidden(session.state)
}
