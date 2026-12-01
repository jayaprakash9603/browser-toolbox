import {
  DEFAULT_DETECTION_SETTINGS,
  addedNodesNeedScan,
  advanceApplicationState,
  analyzeDocument,
  buildAiExtractionText,
  buildSaveDetectedPayload,
  buildSanitizedAiPayload,
  canonicalizeJobUrl,
  emptySavePromptState,
  extractionNeedsAi,
  groundAiExtraction,
  mergeAiExtraction,
  classifyButtonIntent,
  createInitialSession,
  createScanScheduler,
  extractButtonText,
  FORM_MEMORY_FILLED_EVENT,
  loadPersistedSession,
  logJobDetection,
  persistSession,
  rememberSavedJobUrl,
  shouldAutoMarkApplied,
  shouldReusePersistedSession,
  usableDetectedTitle,
  type ApplicationSessionState,
  type ButtonIntent,
  type DetectionSettings,
  type ExtractedJobData,
  type NormalizedBrowserEvent,
  type PageAnalysisSnapshot,
  type SavePromptState,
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
    tabId?: number | null
  }
}

interface BackendHttpAck {
  ok?: boolean
  data?: { status?: number; body?: string }
}

const SAVED_URLS_KEY = 'ja_saved_job_urls_v1'

async function backendJson<T>(
  path: string,
  init: { method?: 'GET' | 'POST'; json?: unknown; idempotencyKey?: string } = {},
): Promise<T | null> {
  const res = await sendRuntimeMessage<BackendHttpAck>({
    type: 'BACKEND_REQUEST',
    path,
    method: init.method ?? (init.json !== undefined ? 'POST' : 'GET'),
    json: init.json,
    idempotencyKey: init.idempotencyKey,
  })
  if (!res?.ok || !res.data || (res.data.status ?? 0) >= 400) return null
  try {
    return JSON.parse(res.data.body || 'null') as T
  } catch {
    return null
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
  let ownTabId: number | null = null

  const contextRes = await sendRuntimeMessage<BackgroundTabContext>({
    type: 'JOB_DETECTOR_GET_TAB_CONTEXT',
    url: window.location.href,
    isTopFrame: window === window.top,
  })
  if (contextRes?.ok && contextRes.data) {
    if (contextRes.data.settings) settings = contextRes.data.settings
    if (contextRes.data.inheritedJob) inheritedJob = contextRes.data.inheritedJob
    if (typeof contextRes.data.tabId === 'number') ownTabId = contextRes.data.tabId
  }

  if (!settings.enabled) return

  let session: ApplicationSessionState | null = await loadPersistedSession(
    {
      jobTitle: inheritedJob?.jobTitle,
      companyName: inheritedJob?.companyName,
      requisitionId: inheritedJob?.requisitionId,
      jobId: inheritedJob?.jobId,
      canonicalUrl: inheritedJob?.canonicalUrl,
      originalJobUrl: inheritedJob?.originalJobUrl,
    },
    ownTabId,
  )
  let lastSnapshot: PageAnalysisSnapshot | null = null
  let lastUrl = window.location.href
  let trackedApplicationId: string | null = null
  let weakPromptActive = false
  let queuedOffline = false
  let saveStatus: SaveJobUiStatus = 'idle'
  let saveError: string | null = null
  let hideAfterSaveTimer: number | null = null
  let promptState: SavePromptState = emptySavePromptState()
  const lookedUpUrls = new Set<string>()
  const pendingLookups = new Set<string>()
  const autoAppliedUrls = new Set<string>()

  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    const stored = await chrome.storage.local.get(SAVED_URLS_KEY).catch(() => ({}))
    const list = (stored as Record<string, unknown>)[SAVED_URLS_KEY]
    if (Array.isArray(list)) {
      promptState = {
        ...promptState,
        savedUrls: list.filter((item): item is string => typeof item === 'string').slice(-500),
      }
    }
  }

  const persistSavedUrls = (): void => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return
    void chrome.storage.local.set({ [SAVED_URLS_KEY]: promptState.savedUrls }).catch(() => undefined)
  }

  const rememberUrls = (urls: Array<string | null | undefined>): void => {
    let next = promptState
    for (const raw of urls) {
      const value = raw?.trim()
      if (!value) continue
      next = rememberSavedJobUrl(next, value)
      try {
        next = rememberSavedJobUrl(next, canonicalizeJobUrl(value))
      } catch {
        /* ignore */
      }
    }
    if (next !== promptState) {
      promptState = next
      persistSavedUrls()
    }
  }

  const ingestDetectedJob = (
    payload: NonNullable<ReturnType<typeof buildSaveDetectedPayload>>,
    portalId: string | null,
  ): void => {
    void backendJson('/api/v1/discovery/ingest/browser', {
      method: 'POST',
      json: {
        mark_saved: true,
        jobs: [
          {
            source: (portalId || 'browser_capture').slice(0, 40),
            job_title: payload.title,
            company_name: payload.company_name || 'Unknown',
            job_url: payload.canonical_url || payload.url,
            location: payload.location,
            work_mode: payload.work_mode,
            employment_type: payload.employment_type,
            job_description: payload.description,
            requisition_id: payload.requisition_id,
            salary_range: payload.salary_range,
          },
        ],
      },
    })
  }

  const detectedPayloadFromSession = () => {
    if (!session || !lastSnapshot) return null
    const canonical = session.job.canonicalUrl || lastSnapshot.portal.canonicalUrl || window.location.href
    const payload = buildSaveDetectedPayload({
      title: usableDetectedTitle(session.job.jobTitle),
      company: session.job.companyName,
      location: session.job.jobLocation,
      workMode: session.job.workMode,
      employmentType: session.job.employmentType,
      portalName: session.job.portalName || lastSnapshot.portal.portalName,
      portalId: lastSnapshot.portal.portalId,
      pageType: lastSnapshot.pageDetection?.pageType ?? lastSnapshot.classification,
      canonicalUrl: canonical,
      url: window.location.href,
      requisitionId: session.job.requisitionId || session.job.jobId,
      description: session.job.jobDescription,
      salaryRange: session.job.salaryRange,
      detectionConfidence: lastSnapshot.confidence.jobIdentityConfidence || lastSnapshot.confidence.overallScore,
    })
    if (!payload) return null
    return { payload, canonical, portalId: lastSnapshot.portal.portalId }
  }

  const markAppliedIfConfident = (intent: ButtonIntent): void => {
    if (!session || !lastSnapshot) return
    const built = detectedPayloadFromSession()
    if (!built) return
    if (autoAppliedUrls.has(built.canonical)) return
    const title = usableDetectedTitle(session.job.jobTitle)
    const identity =
      lastSnapshot.confidence.jobIdentityConfidence || lastSnapshot.confidence.overallScore
    if (!shouldAutoMarkApplied({ buttonIntent: intent, jobIdentityConfidence: identity, title })) {
      return
    }
    autoAppliedUrls.add(built.canonical)
    void backendJson<{ application_id?: string }>(
      '/api/v1/ja/jobs/mark-applied-detected',
      {
        method: 'POST',
        json: built.payload,
        idempotencyKey: `ja_applied_${session.sessionId}_${built.canonical}`,
      },
    ).then((saved) => {
      if (!saved) {
        autoAppliedUrls.delete(built.canonical)
        return
      }
      if (saved.application_id) trackedApplicationId = saved.application_id
      rememberUrls([built.canonical, window.location.href, built.payload.canonical_url, built.payload.url])
      saveStatus = 'saved'
      refreshIndicator()
      ingestDetectedJob(built.payload, built.portalId)
      if (saved.application_id) {
        void backendJson('/api/v1/ja/email-verification/schedule', {
          method: 'POST',
          json: { application_id: saved.application_id, detection_session_id: session?.sessionId },
        })
      }
    })
  }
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
      const built = detectedPayloadFromSession()
      if (!built) {
        saveStatus = 'error'
        saveError = 'Could not save this job. Missing title.'
        refreshIndicator()
        return
      }
      saveStatus = 'saving'
      saveError = null
      refreshIndicator()
      void backendJson<{ application_id?: string; already_existed?: boolean }>(
        '/api/v1/ja/jobs/save-detected',
        {
          method: 'POST',
          json: built.payload,
          idempotencyKey: `ja_save_${session.sessionId}_${built.canonical}`,
        },
      ).then((saved) => {
        if (!saved) {
          saveStatus = 'error'
          saveError = 'Could not save this job. Try again.'
          refreshIndicator()
          return
        }
        if (saved.application_id) trackedApplicationId = saved.application_id
        rememberUrls([built.canonical, window.location.href, built.payload.canonical_url, built.payload.url])
        saveStatus = 'saved'
        refreshIndicator()
        if (hideAfterSaveTimer !== null) window.clearTimeout(hideAfterSaveTimer)
        hideAfterSaveTimer = window.setTimeout(() => {
          hideAfterSaveTimer = null
          indicator.dismissForUrl(window.location.href)
        }, 1400)
        ingestDetectedJob(built.payload, built.portalId)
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
    const canonical = lastSnapshot.portal.canonicalUrl || lastSnapshot.url
    const model = buildJobDetectorIndicatorModel(session, lastSnapshot, {
      showIndicator: settings.showInPageIndicator,
      promptOnWeakSignal: settings.promptOnWeakSignal,
      trackedApplicationId,
      weakPromptActive,
      queuedOffline,
      isTopFrame: window === window.top,
      saveStatus,
      saveError,
      promptEnabled: settings.showInPageIndicator && !pendingLookups.has(canonical),
      promptState,
    })
    indicator.render(model, window.location.href)
    const identity = lastSnapshot.pageIdentity
    const detection = lastSnapshot.pageDetection
    const signals = lastSnapshot.confidence.signals
    logJobDetection({
      url: lastSnapshot.url,
      shown: model.visible,
      indicator: model.visible
        ? `${model.headline} · ${model.detail ?? ''} · ${model.confidence ?? ''}`
        : 'hidden',
      why: identity?.reasons ?? [],
      identity: identity
        ? {
            kind: identity.kind,
            score: identity.score,
            displayAllowed: identity.displayAllowed,
            detailGate: identity.detailGate,
            families: identity.families,
          }
        : null,
      page: detection
        ? {
            type: detection.pageType,
            popup: detection.popupAction,
            scores: detection.scores,
            plus: detection.positiveSignals,
            minus: detection.negativeSignals,
          }
        : null,
      class: lastSnapshot.classification,
      candidate: lastSnapshot.isCandidateJobPage,
      portal: {
        matched: lastSnapshot.portal.matched,
        ats: lastSnapshot.portal.isAts,
        careerPath: lastSnapshot.portal.isCareerPath,
        name: lastSnapshot.portal.portalName,
        score: lastSnapshot.portal.score,
      },
      confidence: {
        overall: lastSnapshot.confidence.overallScore,
        identity: lastSnapshot.confidence.jobIdentityConfidence,
        intent: lastSnapshot.confidence.intentConfidence,
        hits: (Object.keys(signals) as Array<keyof typeof signals>).filter((key) => signals[key]),
      },
      job: { title: lastSnapshot.job.jobTitle, company: lastSnapshot.job.companyName },
      fields: lastSnapshot.form.fields.slice(0, 16).map(
        (field) => `${field.category}:${field.label.slice(0, 40)}${field.populated ? '*' : ''}`,
      ),
    })
  }

  function applyInheritedJob(snap: PageAnalysisSnapshot): PageAnalysisSnapshot {
    if (!inheritedJob) return snap
    return {
      ...snap,
      job: {
        ...snap.job,
        jobTitle: usableDetectedTitle(snap.job.jobTitle) || inheritedJob.jobTitle || snap.job.jobTitle,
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
        const intent = classifyButtonIntent(target, lastSnapshot.form, {
          hasPriorApplicationInteraction: Boolean(
            session && session.state !== 'IDLE' && session.state !== 'VIEWING_JOB',
          ),
          pageUrl: window.location.href,
          classification: lastSnapshot.classification,
        })
        if (intent === 'NONE') return
        const buttonText = extractButtonText(target)
        runScan({ type: 'BUTTON_CLICK', buttonIntent: intent, buttonText })
        if (intent === 'FINAL_SUBMIT') {
          armConfirmationWatch()
          markAppliedIfConfident(intent)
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
        markAppliedIfConfident('FINAL_SUBMIT')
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
    const canonical = snapshot.portal.canonicalUrl || snapshot.job.canonicalUrl || currentUrl
    if (snapshot.pageDetection?.pageType === 'JOB_DETAIL' && !lookedUpUrls.has(canonical)) {
      lookedUpUrls.add(canonical)
      pendingLookups.add(canonical)
      void backendJson<{ saved?: boolean; canonical_url?: string | null }>(
        `/api/v1/ja/jobs/by-url?url=${encodeURIComponent(canonical)}`,
      )
        .then((hit) => {
          if (hit?.saved) rememberUrls([canonical, currentUrl, hit.canonical_url])
        })
        .finally(() => {
          pendingLookups.delete(canonical)
          refreshIndicator()
        })
    }

    if (!snapshot.isCandidateJobPage && !session) {
      indicator.hide()
      return
    }

    attachWatchersIfNeeded()

    if (!session) {
      session = { ...createInitialSession(snapshot), tabId: ownTabId ?? undefined }
    } else if (
      !shouldReusePersistedSession(session, {
        jobTitle: snapshot.job.jobTitle,
        companyName: snapshot.job.companyName,
        requisitionId: snapshot.job.requisitionId,
        jobId: snapshot.job.jobId,
        canonicalUrl: snapshot.job.canonicalUrl,
        originalJobUrl: snapshot.job.originalJobUrl,
      })
    ) {
      session = { ...createInitialSession(snapshot), tabId: ownTabId ?? undefined }
    }

    const transition = advanceApplicationState(
      session,
      snapshot,
      urlChanged && interaction?.type === 'SNAPSHOT' ? { type: 'ROUTE_CHANGE' } : interaction,
    )
    session = ownTabId != null ? { ...transition.session, tabId: ownTabId } : transition.session
    void persistSession(session, ownTabId)
    void backendJson('/api/v1/ja/detection/sessions', {
      method: 'POST',
      json: {
        sessionId: session.sessionId,
        chainStage: session.chainStage,
        state: session.state,
        jobTitle: session.job.jobTitle,
        companyName: session.job.companyName,
        canonicalUrl: session.job.canonicalUrl,
        originalListingUrl: session.originalListingUrl,
        applicationId: trackedApplicationId,
        redirectUrls: session.redirectUrls,
        evidence: snapshot.pageDetection?.explainable ?? {},
      },
    })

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
          chainStage: session.chainStage,
          sessionId: session.sessionId,
          job: session.job,
          originalListingUrl: session.originalListingUrl,
          redirectUrls: session.redirectUrls,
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
  document.addEventListener(FORM_MEMORY_FILLED_EVENT, () => {
    domScheduler?.request('FORM_FILL')
  })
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
