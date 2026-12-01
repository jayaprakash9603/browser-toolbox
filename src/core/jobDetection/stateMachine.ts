import { AUTO_MARK_APPLIED_IDENTITY_MIN } from './applyRules'
import { advanceChainStage, progressStateToChainStage } from './chainStages'
import { usableDetectedTitle } from './savePrompt'
import type {
  ApplicationProgressState,
  ApplicationSessionState,
  ButtonIntent,
  DetectionChainStage,
  NormalizedBrowserEvent,
  PageAnalysisSnapshot,
} from './types'

const STATE_RANK: Record<ApplicationProgressState, number> = {
  IDLE: 0,
  VIEWING_JOB: 1,
  APPLICATION_STARTED: 2,
  FORM_IN_PROGRESS: 3,
  RESUME_UPLOADED: 4,
  FORM_COMPLETED: 5,
  SUBMISSION_ATTEMPTED: 6,
  APPLICATION_SUBMITTED: 7,
  CONFIRMATION_PENDING: 8,
  CONFIRMED: 9,
  APPLICATION_FAILURE: 6,
}

export function createInitialSession(
  snapshot: PageAnalysisSnapshot,
  now = Date.now(),
  sessionId = `jas_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
): ApplicationSessionState {
  return {
    sessionId,
    state: 'IDLE',
    chainStage: progressStateToChainStage('IDLE', snapshot.classification),
    startedAt: null,
    submittedAt: null,
    confirmedAt: null,
    lastUpdatedAt: now,
    job: { ...snapshot.job },
    portalName: snapshot.portal.portalName,
    originalListingUrl: snapshot.classification === 'JOB_LISTING' ? snapshot.url : snapshot.job.originalJobUrl,
    redirectUrls: snapshot.url ? [snapshot.url] : [],
    maxPopulatedFields: snapshot.form.populatedFields,
    maxCandidateFields: snapshot.form.candidateFieldsPopulated,
    resumeUploaded: snapshot.form.resume.uploaded,
    resumeFileName: snapshot.form.resume.fileName,
    resumeFileType: snapshot.form.resume.fileType,
    applicationQuestionsCompleted: snapshot.form.applicationQuestionsCompleted,
    stepsVisited: snapshot.form.hasApplicationForm ? 1 : 0,
    submissionAttempt: null,
    confirmation: snapshot.confirmation,
    confidence: snapshot.confidence,
    classification: snapshot.classification,
    emittedEvents: [],
  }
}

function mergeJobData(
  prev: ApplicationSessionState['job'],
  next: PageAnalysisSnapshot['job'],
): ApplicationSessionState['job'] {
  const preferLonger = (a: string | null, b: string | null): string | null => {
    if (!a) return b
    if (!b) return a
    return b.length > a.length ? b : a
  }
  return {
    jobTitle: usableDetectedTitle(next.jobTitle) || prev.jobTitle || next.jobTitle,
    companyName: next.companyName || prev.companyName,
    companyDomain: next.companyDomain || prev.companyDomain,
    jobLocation: next.jobLocation || prev.jobLocation,
    employmentType: next.employmentType || prev.employmentType,
    workMode: next.workMode || prev.workMode,
    experienceRequired: next.experienceRequired || prev.experienceRequired,
    salaryRange: next.salaryRange || prev.salaryRange,
    jobDescription: preferLonger(prev.jobDescription, next.jobDescription),
    jobId: next.jobId || prev.jobId,
    requisitionId: next.requisitionId || prev.requisitionId,
    originalJobUrl: prev.originalJobUrl || next.originalJobUrl,
    applicationUrl: next.applicationUrl || prev.applicationUrl,
    canonicalUrl: prev.canonicalUrl || next.canonicalUrl,
    portalName: next.portalName || prev.portalName,
    sourceStrategy: next.sourceStrategy !== 'none' ? next.sourceStrategy : prev.sourceStrategy,
  }
}

function hashKey(parts: string[]): string {
  // Fast deterministic FNV-1a 64-bit-like hex fingerprint for idempotency keys
  const input = parts.join('|')
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 0x01000193)
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b)
  }
  return `ja_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`
}

export function buildNormalizedEvent(
  session: ApplicationSessionState,
  snapshot: PageAnalysisSnapshot,
  eventType: NormalizedBrowserEvent['eventType'],
  now = Date.now(),
): NormalizedBrowserEvent {
  const bucket = Math.floor(now / 60_000)
  const idempotencyKey = hashKey([
    session.sessionId,
    eventType,
    session.job.canonicalUrl || snapshot.url,
    session.confirmation.identifiers.applicationId || '',
    eventType === 'FORM_IN_PROGRESS' ? String(bucket) : 'once',
  ])

  return {
    idempotencyKey,
    sessionId: session.sessionId,
    eventType,
    state: session.state,
    classification: session.classification,
    timestamp: new Date(now).toISOString(),
    job: { ...session.job },
    identifiers: {
      applicationId: session.confirmation.identifiers.applicationId,
      candidateId: session.confirmation.identifiers.candidateId,
      submissionId: session.confirmation.identifiers.submissionId,
      referenceNumber: session.confirmation.identifiers.referenceNumber,
      requisitionId: session.confirmation.identifiers.requisitionId || session.job.requisitionId,
      jobId: session.confirmation.identifiers.jobId || session.job.jobId,
    },
    formSummary: {
      totalFields: snapshot.form.totalFields,
      populatedFields: Math.max(session.maxPopulatedFields, snapshot.form.populatedFields),
      requiredFields: snapshot.form.requiredFields,
      requiredPopulated: snapshot.form.requiredPopulated,
      candidateFieldsPopulated: Math.max(
        session.maxCandidateFields,
        snapshot.form.candidateFieldsPopulated,
      ),
      applicationQuestionsCompleted: Math.max(
        session.applicationQuestionsCompleted,
        snapshot.form.applicationQuestionsCompleted,
      ),
      categoriesPopulated: snapshot.form.categoriesPopulated,
      isMultiStep: snapshot.form.wizard.isMultiStep || session.stepsVisited > 1,
      stepsVisited: session.stepsVisited,
      resumeUploaded: session.resumeUploaded,
      resumeFileName: session.resumeFileName,
      resumeFileType: session.resumeFileType,
      coverLetterUploaded: snapshot.form.coverLetterUploaded,
    },
    submission: {
      buttonText: session.submissionAttempt?.buttonText ?? null,
      confirmationSurface: session.confirmation.surface,
      matchedPhrases: session.confirmation.matchedPhrases,
      failureReason: session.confirmation.failureReason,
    },
    confidence: snapshot.confidence,
    fieldMetadata: snapshot.form.fields,
  }
}

export interface TransitionResult {
  session: ApplicationSessionState
  event: NormalizedBrowserEvent | null
}

/**
 * Advances the application progression state machine from a fresh DOM snapshot
 * and/or an explicit user interaction (button click / form submit / resume upload).
 */
export function advanceApplicationState(
  prev: ApplicationSessionState,
  snapshot: PageAnalysisSnapshot,
  interaction?: {
    type: 'BUTTON_CLICK' | 'FORM_SUBMIT' | 'RESUME_SELECTED' | 'ROUTE_CHANGE' | 'SNAPSHOT' | 'USER_CONFIRM'
    buttonIntent?: ButtonIntent
    buttonText?: string
  },
  now = Date.now(),
): TransitionResult {
  const mergedJob = mergeJobData(prev.job, snapshot.job)
  const resumeUploaded = prev.resumeUploaded || snapshot.form.resume.uploaded || interaction?.type === 'RESUME_SELECTED'
  const resumeFileName = snapshot.form.resume.fileName || prev.resumeFileName
  const resumeFileType = snapshot.form.resume.fileType || prev.resumeFileType
  const maxPopulatedFields = Math.max(prev.maxPopulatedFields, snapshot.form.populatedFields)
  const maxCandidateFields = Math.max(prev.maxCandidateFields, snapshot.form.candidateFieldsPopulated)
  const applicationQuestionsCompleted = Math.max(
    prev.applicationQuestionsCompleted,
    snapshot.form.applicationQuestionsCompleted,
  )
  const stepsVisited =
    interaction?.type === 'ROUTE_CHANGE' && snapshot.form.hasApplicationForm
      ? prev.stepsVisited + 1
      : interaction?.buttonIntent === 'NEXT_STEP'
        ? prev.stepsVisited + 1
        : Math.max(prev.stepsVisited, snapshot.form.wizard.currentStep ?? (snapshot.form.hasApplicationForm ? 1 : 0))

  let submissionAttempt = prev.submissionAttempt
  if (
    interaction?.type === 'FORM_SUBMIT' ||
    (interaction?.type === 'BUTTON_CLICK' && interaction.buttonIntent === 'FINAL_SUBMIT')
  ) {
    submissionAttempt = {
      timestamp: now,
      buttonText: interaction.buttonText || 'Submit',
      buttonIntent: 'FINAL_SUBMIT',
      formUrl: snapshot.url,
      formPopulatedCount: maxPopulatedFields,
      resumeUploaded,
    }
  }

  let nextState: ApplicationProgressState = prev.state
  let eventType: NormalizedBrowserEvent['eventType'] | null = null
  const applicationSurface =
    snapshot.classification === 'JOB_APPLICATION_FORM' ||
    snapshot.classification === 'APPLICATION_REVIEW' ||
    interaction?.buttonIntent === 'OPEN_APPLY' ||
    interaction?.buttonIntent === 'NEXT_STEP' ||
    interaction?.buttonIntent === 'FINAL_SUBMIT'

  // Direct user confirmation from weak-signal prompt
  if (interaction?.type === 'USER_CONFIRM') {
    nextState = 'CONFIRMED'
    eventType = 'USER_CONFIRMED_SAVE'
  }
  // Failure guard after submission attempt
  else if (
    submissionAttempt &&
    (snapshot.confirmation.failureDetected ||
      (snapshot.form.hasValidationErrors && now - submissionAttempt.timestamp < 10_000))
  ) {
    nextState = 'APPLICATION_FAILURE'
    eventType = 'SUBMISSION_FAILED'
  }
  // Strong confirmation page / modal / toast / button flip (supports direct landing!)
  else if (
    snapshot.confirmation.strong &&
    (snapshot.portal.matched ||
      submissionAttempt !== null ||
      snapshot.confidence.jobIdentityConfidence >= 35 ||
      STATE_RANK[prev.state] >= STATE_RANK.APPLICATION_STARTED)
  ) {
    nextState = 'CONFIRMED'
    eventType = prev.state === 'CONFIRMED' ? null : 'CONFIRMATION_DETECTED'
  }
  // Explicit submission attempt. High job-identity + final Apply/Submit is enough
  // to record the job as applied without waiting for a confirmation page.
  else if (
    interaction?.type === 'FORM_SUBMIT' ||
    (interaction?.type === 'BUTTON_CLICK' && interaction.buttonIntent === 'FINAL_SUBMIT')
  ) {
    const highIdentity =
      snapshot.confidence.jobIdentityConfidence >= AUTO_MARK_APPLIED_IDENTITY_MIN &&
      Boolean(usableDetectedTitle(mergedJob.jobTitle))
    nextState = highIdentity ? 'APPLICATION_SUBMITTED' : 'SUBMISSION_ATTEMPTED'
    eventType = highIdentity ? 'APPLICATION_SUBMITTED' : 'SUBMISSION_ATTEMPTED'
  }
  // Post-attempt redirect or form disappearance without validation error -> APPLICATION_SUBMITTED / CONFIRMATION_PENDING
  else if (
    submissionAttempt &&
    now - submissionAttempt.timestamp <= 45_000 &&
    !snapshot.form.hasValidationErrors &&
    prev.state === 'SUBMISSION_ATTEMPTED' &&
    (snapshot.url !== submissionAttempt.formUrl || (!snapshot.form.hasApplicationForm && snapshot.confirmation.detected))
  ) {
    nextState = snapshot.confirmation.detected ? 'APPLICATION_SUBMITTED' : 'CONFIRMATION_PENDING'
    eventType = 'APPLICATION_SUBMITTED'
  }
  // Form progression states (never cross into submitted!)
  else if (
    applicationSurface &&
    snapshot.form.hasApplicationForm &&
    (snapshot.form.wizard.isReviewStep ||
      (snapshot.form.requiredFields > 0 &&
        snapshot.form.requiredPopulated >= snapshot.form.requiredFields &&
        (maxCandidateFields >= 3 || resumeUploaded)))
  ) {
    if (STATE_RANK[prev.state] < STATE_RANK.FORM_COMPLETED) {
      nextState = 'FORM_COMPLETED'
      eventType = 'FORM_COMPLETED'
    }
  } else if (applicationSurface && resumeUploaded && !prev.resumeUploaded) {
    if (STATE_RANK[prev.state] < STATE_RANK.RESUME_UPLOADED) {
      nextState = 'RESUME_UPLOADED'
    }
    eventType = 'RESUME_UPLOADED'
  } else if (
    applicationSurface &&
    snapshot.form.hasApplicationForm &&
    (maxPopulatedFields >= 2 || maxCandidateFields >= 1 || interaction?.buttonIntent === 'NEXT_STEP')
  ) {
    if (STATE_RANK[prev.state] < STATE_RANK.FORM_IN_PROGRESS) {
      nextState = 'FORM_IN_PROGRESS'
      eventType = 'FORM_IN_PROGRESS'
    }
  } else if (
    (applicationSurface && snapshot.form.hasApplicationForm) ||
    (interaction?.type === 'BUTTON_CLICK' && interaction.buttonIntent === 'OPEN_APPLY')
  ) {
    if (STATE_RANK[prev.state] < STATE_RANK.APPLICATION_STARTED) {
      nextState = 'APPLICATION_STARTED'
      eventType = 'APPLICATION_STARTED'
    }
  } else if (
    snapshot.classification === 'JOB_DETAILS' ||
    snapshot.classification === 'JOB_LISTING' ||
    snapshot.classification === 'JOB_SEARCH_RESULTS'
  ) {
    if (prev.state === 'IDLE') {
      nextState = 'VIEWING_JOB'
      eventType = 'JOB_VIEWED'
    }
  }

  const startedAt =
    prev.startedAt ??
    (STATE_RANK[nextState] >= STATE_RANK.APPLICATION_STARTED ? now : null)
  const submittedAt =
    prev.submittedAt ??
    (nextState === 'APPLICATION_SUBMITTED' ||
    nextState === 'CONFIRMATION_PENDING' ||
    nextState === 'CONFIRMED'
      ? now
      : null)
  const confirmedAt = prev.confirmedAt ?? (nextState === 'CONFIRMED' ? now : null)

  const proposedStage: DetectionChainStage = progressStateToChainStage(
    nextState,
    snapshot.classification,
  )
  const chainStage = advanceChainStage(prev.chainStage ?? 'JOB_DETAILS', proposedStage)
  const redirectUrls = prev.redirectUrls ?? []
  const nextRedirects =
    snapshot.url && !redirectUrls.includes(snapshot.url)
      ? [...redirectUrls, snapshot.url].slice(-40)
      : redirectUrls
  const updated: ApplicationSessionState = {
    ...prev,
    state: nextState,
    chainStage,
    startedAt,
    submittedAt,
    confirmedAt,
    lastUpdatedAt: now,
    job: mergedJob,
    portalName: snapshot.portal.portalName || prev.portalName,
    originalListingUrl: prev.originalListingUrl || mergedJob.originalJobUrl,
    redirectUrls: nextRedirects,
    maxPopulatedFields,
    maxCandidateFields,
    resumeUploaded,
    resumeFileName,
    resumeFileType,
    applicationQuestionsCompleted,
    stepsVisited,
    submissionAttempt,
    confirmation: snapshot.confirmation.detected ? snapshot.confirmation : prev.confirmation,
    confidence: snapshot.confidence,
    classification: snapshot.classification,
    emittedEvents: eventType ? [...prev.emittedEvents, eventType] : prev.emittedEvents,
  }

  const event = eventType ? buildNormalizedEvent(updated, snapshot, eventType, now) : null
  return { session: updated, event }
}
