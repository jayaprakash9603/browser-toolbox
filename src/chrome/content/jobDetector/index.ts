import {
  DEFAULT_DETECTION_SETTINGS,
  advanceApplicationState,
  analyzeDocument,
  buildSanitizedAiPayload,
  classifyButtonIntent,
  createInitialSession,
  extractButtonText,
  matchJobPortal,
  type ApplicationSessionState,
  type DetectionSettings,
  type ExtractedJobData,
  type NormalizedBrowserEvent,
  type PageAnalysisSnapshot,
} from '@/core/jobDetection'

import { JobDetectorIndicator, type IndicatorViewModel } from './indicator'

interface DetectorWindowScope {
  __btJobDetectorInstalled?: boolean
}

const win = window as unknown as DetectorWindowScope
if (!win.__btJobDetectorInstalled) {
  win.__btJobDetectorInstalled = true
  void startJobDetector()
}

interface BackgroundEventAck {
  ok?: boolean
  data?: {
    applicationId?: string | null
    reviewRequired?: boolean
    queuedOffline?: boolean
    status?: string
  }
}

interface BackgroundTabContext {
  ok?: boolean
  data?: {
    inheritedJob?: Partial<ExtractedJobData> | null
    settings?: DetectionSettings
  }
}

interface BackgroundAiClassifyResult {
  ok?: boolean
  data?: {
    classification?: PageAnalysisSnapshot['classification']
    confidence?: number
  }
}

function sendRuntimeMessage<T>(payload: Record<string, unknown>): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(payload, (response: T) => {
        if (chrome.runtime.lastError) {
          resolve(null)
          return
        }
        resolve(response ?? null)
      })
    } catch {
      resolve(null)
    }
  })
}

function buildIndicatorModel(
  session: ApplicationSessionState,
  snapshot: PageAnalysisSnapshot,
  opts: {
    showIndicator: boolean
    promptOnWeakSignal: boolean
    trackedApplicationId: string | null
    weakPromptActive: boolean
    queuedOffline: boolean
  },
): IndicatorViewModel {
  const isTopFrame = window === window.top
  if (!isTopFrame || !opts.showIndicator || !snapshot.isCandidateJobPage) {
    return { visible: false, tone: 'neutral', state: session.state, headline: '', subtitle: '' }
  }

  const company = session.job.companyName || snapshot.portal.portalName || 'Job Portal'
  const role = session.job.jobTitle || snapshot.pageTitle || 'Job Application'
  const subtitle = `${role} · ${company}`

  if (session.state === 'CONFIRMED' || session.state === 'APPLICATION_SUBMITTED') {
    const refId =
      session.confirmation.identifiers.applicationId ||
      session.confirmation.identifiers.referenceNumber ||
      session.confirmation.identifiers.requisitionId
    return {
      visible: true,
      tone: 'success',
      state: session.state,
      headline: session.state === 'CONFIRMED' ? 'Application confirmed!' : 'Application tracked!',
      subtitle,
      detail: refId
        ? `Reference: ${refId}${session.resumeUploaded ? ' · Resume detected' : ''}`
        : session.resumeUploaded
          ? `Resume: ${session.resumeFileName ?? 'Attached'}`
          : 'Synced to Job Assistant Kanban',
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
      subtitle,
      detail: 'Submission button was clicked, but no confirmation banner appeared yet.',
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
      subtitle,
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
      headline: 'Submitting… watching for confirmation',
      subtitle,
      detail: 'Observing confirmation modal, redirect, or reference ID…',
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
      headline: session.state === 'FORM_COMPLETED' ? 'Ready to submit application' : 'Tracking application progress',
      subtitle,
      detail: parts.join(' · '),
      confidence: snapshot.confidence.intentConfidence,
      progressPercent: pct,
      queuedOffline: opts.queuedOffline,
    }
  }

  if (snapshot.classification === 'JOB_DETAILS' || snapshot.classification === 'JOB_LISTING') {
    return {
      visible: true,
      tone: 'neutral',
      state: session.state,
      headline: 'Job posting detected',
      subtitle,
      detail: [session.job.jobLocation, session.job.workMode, session.job.salaryRange]
        .filter(Boolean)
        .join(' · ') || 'Click Apply to track automatically, or save for later.',
      confidence: snapshot.confidence.jobIdentityConfidence,
      showSaveJob: true,
      queuedOffline: opts.queuedOffline,
    }
  }

  return { visible: false, tone: 'neutral', state: session.state, headline: '', subtitle: '' }
}

async function startJobDetector(): Promise<void> {
  let settings: DetectionSettings = { ...DEFAULT_DETECTION_SETTINGS }
  let inheritedJob: Partial<ExtractedJobData> | null = null

  const contextRes = await sendRuntimeMessage<BackgroundTabContext>({
    type: 'JOB_DETECTOR_GET_TAB_CONTEXT',
    url: window.location.href,
    isTopFrame: window === window.top,
  })
  if (contextRes?.ok && contextRes.data) {
    if (contextRes.data.settings) settings = contextRes.data.settings
    if (contextRes.data.inheritedJob) inheritedJob = contextRes.data.inheritedJob
  }

  if (!settings.enabled) return

  let session: ApplicationSessionState | null = null
  let lastSnapshot: PageAnalysisSnapshot | null = null
  let lastUrl = window.location.href
  let trackedApplicationId: string | null = null
  let weakPromptActive = false
  let queuedOffline = false
  const aiCheckedUrls = new Set<string>()
  let mutationTimer: number | null = null
  let inputDebounceTimer: number | null = null
  let confirmationWatchTimer: number | null = null
  let observer: MutationObserver | null = null
  let watchingActive = false

  const emitEvent = async (event: NormalizedBrowserEvent): Promise<void> => {
    const ack = await sendRuntimeMessage<BackgroundEventAck>({
      type: 'JOB_DETECTOR_EVENT',
      event,
      isTopFrame: window === window.top,
    })
    if (ack?.ok && ack.data) {
      if (ack.data.applicationId) trackedApplicationId = ack.data.applicationId
      queuedOffline = Boolean(ack.data.queuedOffline)
    }
    refreshIndicator()
  }

  const indicator = new JobDetectorIndicator({
    onSaveJob: () => {
      if (!session || !lastSnapshot) return
      const next = advanceApplicationState(session, lastSnapshot, { type: 'SNAPSHOT' })
      session = next.session
      const manualSave: NormalizedBrowserEvent = {
        idempotencyKey: `ja_save_${session.sessionId}_${Date.now().toString(36)}`,
        sessionId: session.sessionId,
        eventType: 'JOB_VIEWED',
        state: 'VIEWING_JOB',
        classification: lastSnapshot.classification,
        timestamp: new Date().toISOString(),
        job: session.job,
        identifiers: session.confirmation.identifiers,
        formSummary: {
          totalFields: lastSnapshot.form.totalFields,
          populatedFields: session.maxPopulatedFields,
          requiredFields: lastSnapshot.form.requiredFields,
          requiredPopulated: lastSnapshot.form.requiredPopulated,
          candidateFieldsPopulated: session.maxCandidateFields,
          applicationQuestionsCompleted: session.applicationQuestionsCompleted,
          categoriesPopulated: lastSnapshot.form.categoriesPopulated,
          isMultiStep: lastSnapshot.form.wizard.isMultiStep,
          stepsVisited: session.stepsVisited,
          resumeUploaded: session.resumeUploaded,
          resumeFileName: session.resumeFileName,
          resumeFileType: session.resumeFileType,
          coverLetterUploaded: lastSnapshot.form.coverLetterUploaded,
        },
        submission: {
          buttonText: 'Save Job',
          confirmationSurface: 'none',
          matchedPhrases: [],
          failureReason: null,
        },
        confidence: lastSnapshot.confidence,
        fieldMetadata: [],
      }
      void emitEvent(manualSave)
    },
    onConfirmApplied: () => {
      if (!session || !lastSnapshot) return
      weakPromptActive = false
      const res = advanceApplicationState(session, lastSnapshot, { type: 'USER_CONFIRM' })
      session = res.session
      if (res.event) void emitEvent(res.event)
      refreshIndicator()
    },
    onSaveDraft: () => {
      weakPromptActive = false
      if (!session || !lastSnapshot) return
      const draftRes = advanceApplicationState(session, lastSnapshot, { type: 'SNAPSHOT' })
      session = draftRes.session
      const draftEvent: NormalizedBrowserEvent = {
        idempotencyKey: `ja_draft_${session.sessionId}_${Date.now().toString(36)}`,
        sessionId: session.sessionId,
        eventType: 'FORM_IN_PROGRESS',
        state: 'FORM_IN_PROGRESS',
        classification: lastSnapshot.classification,
        timestamp: new Date().toISOString(),
        job: session.job,
        identifiers: session.confirmation.identifiers,
        formSummary: {
          totalFields: lastSnapshot.form.totalFields,
          populatedFields: session.maxPopulatedFields,
          requiredFields: lastSnapshot.form.requiredFields,
          requiredPopulated: lastSnapshot.form.requiredPopulated,
          candidateFieldsPopulated: session.maxCandidateFields,
          applicationQuestionsCompleted: session.applicationQuestionsCompleted,
          categoriesPopulated: lastSnapshot.form.categoriesPopulated,
          isMultiStep: lastSnapshot.form.wizard.isMultiStep,
          stepsVisited: session.stepsVisited,
          resumeUploaded: session.resumeUploaded,
          resumeFileName: session.resumeFileName,
          resumeFileType: session.resumeFileType,
          coverLetterUploaded: lastSnapshot.form.coverLetterUploaded,
        },
        submission: {
          buttonText: session.submissionAttempt?.buttonText ?? null,
          confirmationSurface: 'none',
          matchedPhrases: [],
          failureReason: null,
        },
        confidence: lastSnapshot.confidence,
        fieldMetadata: lastSnapshot.form.fields,
      }
      void emitEvent(draftEvent)
    },
    onOpenPanel: (appId) => {
      void sendRuntimeMessage({
        type: 'JOB_DETECTOR_OPEN_PANEL',
        tab: appId ? 'pipeline' : 'review',
        applicationId: appId ?? null,
      })
    },
    onDismiss: () => {
      weakPromptActive = false
    },
  })

  function refreshIndicator(): void {
    if (!session || !lastSnapshot) return
    const model = buildIndicatorModel(session, lastSnapshot, {
      showIndicator: settings.showInPageIndicator,
      promptOnWeakSignal: settings.promptOnWeakSignal,
      trackedApplicationId,
      weakPromptActive,
      queuedOffline,
    })
    indicator.render(model, window.location.href)
  }

  function applyInheritedJob(snap: PageAnalysisSnapshot): PageAnalysisSnapshot {
    if (!inheritedJob) return snap
    return {
      ...snap,
      job: {
        ...snap.job,
        jobTitle: snap.job.jobTitle || inheritedJob.jobTitle || null,
        companyName: snap.job.companyName || inheritedJob.companyName || null,
        companyDomain: snap.job.companyDomain || inheritedJob.companyDomain || null,
        jobLocation: snap.job.jobLocation || inheritedJob.jobLocation || null,
        jobDescription:
          snap.job.jobDescription && snap.job.jobDescription.length > (inheritedJob.jobDescription?.length ?? 0)
            ? snap.job.jobDescription
            : inheritedJob.jobDescription || snap.job.jobDescription,
        originalJobUrl: inheritedJob.originalJobUrl || snap.job.originalJobUrl,
        jobId: snap.job.jobId || inheritedJob.jobId || null,
        requisitionId: snap.job.requisitionId || inheritedJob.requisitionId || null,
      },
    }
  }

  function armConfirmationWatch(): void {
    if (confirmationWatchTimer !== null) window.clearTimeout(confirmationWatchTimer)
    let checks = 0
    const poll = () => {
      checks += 1
      runScan({ type: 'SNAPSHOT' })
      if (!session || session.state === 'CONFIRMED' || session.state === 'APPLICATION_FAILURE') {
        confirmationWatchTimer = null
        return
      }
      if (checks === 5 && session.state === 'SUBMISSION_ATTEMPTED') {
        // After ~7.5s with no confirmation banner or error, surface non-intrusive weak-signal prompt
        weakPromptActive = true
        refreshIndicator()
      }
      if (checks < 22) {
        confirmationWatchTimer = window.setTimeout(poll, 1500)
      } else {
        confirmationWatchTimer = null
      }
    }
    confirmationWatchTimer = window.setTimeout(poll, 1200)
  }

  function attachWatchersIfNeeded(): void {
    if (watchingActive) return
    watchingActive = true

    observer = new MutationObserver(() => {
      if (mutationTimer !== null) window.clearTimeout(mutationTimer)
      mutationTimer = window.setTimeout(() => {
        mutationTimer = null
        runScan({ type: 'SNAPSHOT' })
      }, 650)
    })
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true })
    }

    // Delegated form metadata watcher (debounced — never captures keystrokes or values)
    document.addEventListener(
      'change',
      (event) => {
        const target = event.target
        if (target instanceof HTMLInputElement && target.type === 'file' && target.files?.length) {
          runScan({ type: 'RESUME_SELECTED' })
          return
        }
        if (inputDebounceTimer !== null) window.clearTimeout(inputDebounceTimer)
        inputDebounceTimer = window.setTimeout(() => {
          inputDebounceTimer = null
          runScan({ type: 'SNAPSHOT' })
        }, 750)
      },
      true,
    )

    document.addEventListener(
      'click',
      (event) => {
        const target = event.target instanceof Element ? event.target.closest('button, a, [role="button"], input[type="submit"], input[type="button"]') : null
        if (!target || !lastSnapshot) return
        const intent = classifyButtonIntent(
          target,
          lastSnapshot.form,
          Boolean(session && session.state !== 'IDLE' && session.state !== 'VIEWING_JOB'),
        )
        if (intent === 'NONE') return
        const buttonText = extractButtonText(target)
        runScan({ type: 'BUTTON_CLICK', buttonIntent: intent, buttonText })
        if (intent === 'FINAL_SUBMIT') {
          armConfirmationWatch()
        }
      },
      true,
    )

    document.addEventListener(
      'submit',
      () => {
        if (!lastSnapshot || !lastSnapshot.form.hasApplicationForm) return
        runScan({ type: 'FORM_SUBMIT', buttonIntent: 'FINAL_SUBMIT', buttonText: 'Form Submit' })
        armConfirmationWatch()
      },
      true,
    )
  }

  function runScan(
    interaction: Parameters<typeof advanceApplicationState>[2],
  ): void {
    const currentUrl = window.location.href
    const urlChanged = currentUrl !== lastUrl
    if (urlChanged) {
      lastUrl = currentUrl
      indicator.resetDismissForUrl(currentUrl)
    }

    const hadSubmission = Boolean(session?.submissionAttempt)
    const rawSnapshot = analyzeDocument(document, currentUrl, {
      settings,
      submissionInteracted: hadSubmission || interaction?.buttonIntent === 'FINAL_SUBMIT',
    })
    const snapshot = applyInheritedJob(rawSnapshot)
    lastSnapshot = snapshot

    if (!snapshot.isCandidateJobPage && !session) {
      indicator.hide()
      return
    }

    attachWatchersIfNeeded()

    if (!session) {
      session = createInitialSession(snapshot)
    }

    const transition = advanceApplicationState(
      session,
      snapshot,
      urlChanged && interaction?.type === 'SNAPSHOT' ? { type: 'ROUTE_CHANGE' } : interaction,
    )
    session = transition.session

    // Publish latest state to background (throttled to meaningful transitions or initial discovery)
    if (transition.event) {
      if (transition.event.eventType === 'CONFIRMATION_DETECTED') {
        weakPromptActive = false
      }
      void emitEvent(transition.event)
    } else if (urlChanged && snapshot.isCandidateJobPage) {
      void sendRuntimeMessage({
        type: 'JOB_DETECTOR_TAB_SNAPSHOT',
        snapshot: {
          url: currentUrl,
          classification: snapshot.classification,
          state: session.state,
          job: session.job,
          confidence: snapshot.confidence,
        },
        isTopFrame: window === window.top,
      })
    }

    // Request Ollama AI classification only when deterministic confidence is ambiguous
    if (
      snapshot.needsAiClassification &&
      settings.aiClassificationEnabled &&
      !aiCheckedUrls.has(snapshot.portal.canonicalUrl)
    ) {
      aiCheckedUrls.add(snapshot.portal.canonicalUrl)
      const aiPayload = buildSanitizedAiPayload(document, snapshot)
      void sendRuntimeMessage<BackgroundAiClassifyResult>({
        type: 'JOB_DETECTOR_AI_CLASSIFY',
        payload: aiPayload,
      }).then((res) => {
        if (!res?.ok || !res.data?.classification || !session || !lastSnapshot) return
        const aiClass = res.data.classification
        if (aiClass === 'NOT_JOB_RELATED') {
          indicator.hide()
          return
        }
        lastSnapshot = { ...lastSnapshot, classification: aiClass, isCandidateJobPage: true }
        const updated = advanceApplicationState(session, lastSnapshot, { type: 'SNAPSHOT' })
        session = updated.session
        if (updated.event) void emitEvent(updated.event)
        refreshIndicator()
      })
    }

    refreshIndicator()
  }

  // Fast-path check: exit cleanly if non-job URL AND no job/form DOM signals yet
  const initialPortal = matchJobPortal(window.location.href, settings.customPortals, document)
  const hasQuickFormHint = Boolean(
    initialPortal.matched ||
      document.querySelector('script[type="application/ld+json"], input[type="file"], form'),
  )
  if (hasQuickFormHint) {
    runScan({ type: 'SNAPSHOT' })
  }

  // Lightweight SPA URL watcher (no prototype patching, safe on all sites)
  window.addEventListener('popstate', () => runScan({ type: 'ROUTE_CHANGE' }))
  window.addEventListener('hashchange', () => runScan({ type: 'ROUTE_CHANGE' }))
  window.setInterval(() => {
    if (window.location.href !== lastUrl) {
      runScan({ type: 'ROUTE_CHANGE' })
    }
  }, 1500)

  // Live settings updates from side panel
  chrome.runtime.onMessage.addListener((raw: unknown) => {
    if (!raw || typeof raw !== 'object') return false
    const msg = raw as { type?: string; settings?: DetectionSettings }
    if (msg.type === 'JOB_DETECTOR_SETTINGS_PUSH' && msg.settings) {
      settings = msg.settings
      if (!settings.enabled) {
        indicator.hide()
        observer?.disconnect()
        observer = null
        watchingActive = false
      } else {
        runScan({ type: 'SNAPSHOT' })
      }
    }
    return false
  })
}
