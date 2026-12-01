import {
  DEFAULT_DETECTION_SETTINGS,
  addedNodesNeedScan,
  advanceApplicationState,
  analyzeDocument,
  buildAiExtractionText,
  buildSanitizedAiPayload,
  extractionNeedsAi,
  groundAiExtraction,
  mergeAiExtraction,
  classifyButtonIntent,
  createInitialSession,
  createScanScheduler,
  extractButtonText,
  type ApplicationSessionState,
  type DetectionSettings,
  type ExtractedJobData,
  type NormalizedBrowserEvent,
  type PageAnalysisSnapshot,
  type ScanScheduler,
} from '@/core/jobDetection'
import {
  buildJobDetectorIndicatorModel,
  type SaveJobUiStatus,
} from '@/core/jobDetection/indicatorModel'

import { JobDetectorIndicator } from './indicator'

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
  let saveStatus: SaveJobUiStatus = 'idle'
  let saveError: string | null = null
  let hideAfterSaveTimer: number | null = null
  const aiCheckedUrls = new Set<string>()
  const aiExtractedUrls = new Set<string>()
  // Debounced, coalesced scan requests from DOM mutations, route changes and startup.
  let domScheduler: ScanScheduler | null = null
  let inputDebounceTimer: number | null = null
  let confirmationWatchTimer: number | null = null
  let observer: MutationObserver | null = null
  let watchingActive = false

  const emitEvent = async (event: NormalizedBrowserEvent): Promise<BackgroundEventAck | null> => {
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
    return ack
  }

  const indicator = new JobDetectorIndicator({
    onSaveJob: () => {
      if (!session || !lastSnapshot || saveStatus === 'saving' || saveStatus === 'saved') return
      const next = advanceApplicationState(session, lastSnapshot, { type: 'SNAPSHOT' })
      session = next.session
      saveStatus = 'saving'
      saveError = null
      refreshIndicator()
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
      void emitEvent(manualSave).then((ack) => {
        const saved = Boolean(ack?.ok) || Boolean(ack?.data?.queuedOffline)
        if (saved) {
          saveStatus = 'saved'
          refreshIndicator()
          if (hideAfterSaveTimer !== null) window.clearTimeout(hideAfterSaveTimer)
          hideAfterSaveTimer = window.setTimeout(() => {
            hideAfterSaveTimer = null
            indicator.dismissForUrl(window.location.href)
          }, 1400)
          return
        }
        saveStatus = 'error'
        saveError = 'Could not save this job. Try again.'
        refreshIndicator()
      })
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
      saveStatus = 'idle'
      saveError = null
    },
  })

  function refreshIndicator(): void {
    if (!session || !lastSnapshot) return
    const model = buildJobDetectorIndicatorModel(session, lastSnapshot, {
      showIndicator: settings.showInPageIndicator,
      promptOnWeakSignal: settings.promptOnWeakSignal,
      trackedApplicationId,
      weakPromptActive,
      queuedOffline,
      isTopFrame: window === window.top,
      saveStatus,
      saveError,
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

  // Always observes the DOM (not only after a candidate page is found) so content that
  // renders later on the same URL is still analysed. Only job-relevant additions schedule a scan.
  function ensureDomObserver(): void {
    if (observer || !document.body) return
    observer = new MutationObserver((records) => {
      const added = records.flatMap((record) => Array.from(record.addedNodes))
      if (added.length > 0 && addedNodesNeedScan(added)) domScheduler?.request('DOM_MUTATION')
    })
    observer.observe(document.body, { childList: true, subtree: true })
  }

  function attachWatchersIfNeeded(): void {
    if (watchingActive) return
    watchingActive = true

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
      saveStatus = 'idle'
      saveError = null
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

    // AI extraction fallback: only when deterministic extraction misses title or description,
    // and only with the user's AI setting on. Output is grounded and fills empty fields only.
    if (settings.aiClassificationEnabled && extractionNeedsAi(snapshot.job) && !aiExtractedUrls.has(snapshot.portal.canonicalUrl)) {
      aiExtractedUrls.add(snapshot.portal.canonicalUrl)
      const excerpt = buildAiExtractionText(document)
      if (excerpt.length >= 200) {
        void sendRuntimeMessage<{ ok: boolean; data?: unknown }>({ type: 'JOB_DETECTOR_AI_EXTRACT', text: excerpt }).then((res) => {
          if (!res?.ok || !lastSnapshot) return
          const candidate = groundAiExtraction(res.data, excerpt)
          const merged = mergeAiExtraction(lastSnapshot.job, candidate)
          lastSnapshot = { ...lastSnapshot, job: merged }
          if (session) {
            session = {
              ...session,
              job: {
                ...session.job,
                jobTitle: session.job.jobTitle ?? merged.jobTitle,
                companyName: session.job.companyName ?? merged.companyName,
              },
            }
          }
          refreshIndicator()
        })
      }
    }

    refreshIndicator()
  }

  domScheduler = createScanScheduler({
    run: (reasons) => runScan({ type: reasons.includes('ROUTE_CHANGE') ? 'ROUTE_CHANGE' : 'SNAPSHOT' }),
  })
  // One analysis after load (debounced so client-rendered pages can settle), then
  // mutation-driven rescans. Replaces the old form-only fast path, which missed
  // job pages without a form or structured data.
  domScheduler.request('INITIAL')
  ensureDomObserver()

  // SPA route watcher. popstate/hashchange are immediate; pushState/replaceState are
  // caught by the URL poll because isolated-world scripts cannot observe page-world history patches.
  window.addEventListener('popstate', () => domScheduler?.request('ROUTE_CHANGE'))
  window.addEventListener('hashchange', () => domScheduler?.request('ROUTE_CHANGE'))
  window.setInterval(() => {
    if (window.location.href !== lastUrl) domScheduler?.request('ROUTE_CHANGE')
  }, 1000)

  // Live settings updates from side panel
  chrome.runtime.onMessage.addListener((raw: unknown) => {
    if (!raw || typeof raw !== 'object') return false
    const msg = raw as { type?: string; settings?: DetectionSettings }
    if (msg.type === 'JOB_DETECTOR_SETTINGS_PUSH' && msg.settings) {
      settings = msg.settings
      if (!settings.enabled) {
        indicator.hide()
        domScheduler?.cancel()
        observer?.disconnect()
        observer = null
        watchingActive = false
      } else {
        ensureDomObserver()
        domScheduler?.request('SETTINGS')
      }
    }
    return false
  })
}
