import { enqueueOutbox } from '@/core/backend/outbox'
import { clearPersistedSession } from '@/core/jobDetection/sessionPersistence'
import { loadDetectionSettings, saveDetectionSettings } from '@/core/jobDetection/storage'
import type {
  DetectionSettings,
  ExtractedJobData,
  NormalizedBrowserEvent,
  PageClassification,
  SanitizedAiPagePayload,
} from '@/core/jobDetection/types'
import { createLogger } from '@/core/logging'
import { registerMessageHandler } from '@/core/messaging'
import { setPanelRouteIntent } from '@/core/panel/navigationSession'
import { isRestrictedCaptureUrl } from '@/core/screenshot/restricted'
import { openExtensionPanel } from '@/platform/panel'

import { backendFetch, getPublicState, refreshPublicCounts } from '../backend/runtime'
import { reconcileContentScripts } from '../scriptRegistry'
import { JOB_ASSISTANT_ROUTE } from './menus'
import { buildOutboundEvent } from '../../../core/jobDetection/sanitizeOutbound'

const logger = createLogger('job-detector')

export const JOB_DETECTOR_SCRIPT_ID = 'bt-job-detector'
export const JOB_DETECTOR_SCRIPT_JS = 'job-detector/scripts/detector.js'
const TAB_CONTEXT_STORAGE_KEY = 'job_detector_tab_contexts_v1'
const NOTIFIED_KEYS_LIMIT = 80

export interface TabJobContext {
  tabId: number
  url: string
  state: string
  chainStage?: string
  sessionId?: string
  classification: PageClassification
  job: Partial<ExtractedJobData>
  confidenceOverall: number
  submissionConfidence: number
  applicationId?: string | null
  reviewRequired?: boolean
  originalListingUrl?: string | null
  redirectUrls?: string[]
  updatedAt: number
}

const tabContexts = new Map<number, TabJobContext>()
const parentHandoffByTab = new Map<number, Partial<ExtractedJobData>>()
const recentIdempotency = new Map<string, number>()
const notifiedFingerprints = new Set<string>()
const notificationActions = new Map<string, { route: string }>()

function isHttpUrl(url: string | undefined): url is string {
  return Boolean(url && /^https?:/i.test(url) && !isRestrictedCaptureUrl(url))
}

function broadcastTabUpdate(context: TabJobContext): void {
  void chrome.runtime
    .sendMessage({ type: 'JOB_DETECTOR_TAB_UPDATE', context })
    .catch(() => undefined)
}

async function persistTabContexts(): Promise<void> {
  if (!chrome.storage?.session) return
  const entries = [...tabContexts.values()]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 40)
  await chrome.storage.session.set({ [TAB_CONTEXT_STORAGE_KEY]: entries }).catch(() => undefined)
}

async function restoreTabContexts(): Promise<void> {
  if (!chrome.storage?.session) return
  const stored = await chrome.storage.session.get(TAB_CONTEXT_STORAGE_KEY).catch(() => ({}))
  const list = (stored as Record<string, unknown>)[TAB_CONTEXT_STORAGE_KEY]
  if (!Array.isArray(list)) return
  for (const item of list) {
    if (item && typeof item === 'object' && typeof (item as TabJobContext).tabId === 'number') {
      const ctx = item as TabJobContext
      tabContexts.set(ctx.tabId, ctx)
    }
  }
}

export async function syncJobDetectorContentScript(): Promise<void> {
  const settings = await loadDetectionSettings()
  const desired: chrome.scripting.RegisteredContentScript[] = settings.enabled
    ? [
        {
          id: JOB_DETECTOR_SCRIPT_ID,
          js: [JOB_DETECTOR_SCRIPT_JS],
          matches: ['http://*/*', 'https://*/*'],
          runAt: 'document_idle',
          allFrames: true,
        },
      ]
    : []
  try {
    await reconcileContentScripts([JOB_DETECTOR_SCRIPT_ID], desired)
  } catch (error) {
    logger.debug('job detector script reconcile skipped', error)
  }
}

async function pushSettingsToOpenTabs(settings: DetectionSettings): Promise<void> {
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] }).catch(() => [])
  for (const tab of tabs) {
    if (tab.id == null) continue
    void chrome.tabs
      .sendMessage(tab.id, { type: 'JOB_DETECTOR_SETTINGS_PUSH', settings })
      .catch(() => undefined)
  }
}

function shouldDeduplicateEvent(key: string, tabId?: number | null): boolean {
  const now = Date.now()
  const scoped = tabId != null ? `${tabId}:${key}` : key
  const prev = recentIdempotency.get(scoped)
  if (prev && now - prev < 15_000) return true
  recentIdempotency.set(scoped, now)
  if (recentIdempotency.size > 300) {
    for (const [k, ts] of recentIdempotency) {
      if (now - ts > 60_000) recentIdempotency.delete(k)
    }
  }
  return false
}

function mergeJobIntoContext(
  prev: Partial<ExtractedJobData> | undefined,
  next: Partial<ExtractedJobData>,
): Partial<ExtractedJobData> {
  const preferLonger = (a?: string | null, b?: string | null): string | null => {
    if (!a) return b ?? null
    if (!b) return a
    return b.length > a.length ? b : a
  }
  return {
    jobTitle: next.jobTitle || prev?.jobTitle || null,
    companyName: next.companyName || prev?.companyName || null,
    companyDomain: next.companyDomain || prev?.companyDomain || null,
    jobLocation: next.jobLocation || prev?.jobLocation || null,
    employmentType: next.employmentType || prev?.employmentType || null,
    workMode: next.workMode || prev?.workMode || null,
    experienceRequired: next.experienceRequired || prev?.experienceRequired || null,
    salaryRange: next.salaryRange || prev?.salaryRange || null,
    jobDescription: preferLonger(prev?.jobDescription, next.jobDescription),
    jobId: next.jobId || prev?.jobId || null,
    requisitionId: next.requisitionId || prev?.requisitionId || null,
    originalJobUrl: prev?.originalJobUrl || next.originalJobUrl || null,
    applicationUrl: next.applicationUrl || prev?.applicationUrl || '',
    canonicalUrl: prev?.canonicalUrl || next.canonicalUrl || '',
    portalName: next.portalName || prev?.portalName || null,
  }
}

function maybeNotifySubmission(
  event: NormalizedBrowserEvent,
  result: { applicationId?: string | null; reviewRequired?: boolean },
  settings: DetectionSettings,
): void {
  if (!settings.desktopNotifications || !chrome.notifications) return
  if (
    event.eventType !== 'CONFIRMATION_DETECTED' &&
    event.eventType !== 'APPLICATION_SUBMITTED' &&
    event.eventType !== 'USER_CONFIRMED_SAVE'
  ) {
    return
  }

  const fingerprint = `${event.job.canonicalUrl}|${event.job.companyName ?? ''}|${event.job.jobTitle ?? ''}`
  if (notifiedFingerprints.has(fingerprint)) return
  notifiedFingerprints.add(fingerprint)
  if (notifiedFingerprints.size > NOTIFIED_KEYS_LIMIT) {
    const first = notifiedFingerprints.values().next().value
    if (first) notifiedFingerprints.delete(first)
  }

  const company = event.job.companyName || event.job.portalName || 'Company'
  const title = event.job.jobTitle || 'Job Application'
  const confidence = event.confidence.submissionConfidence || event.confidence.overallScore
  const confirmed = event.state === 'CONFIRMED'
  const notifId = `bt-ja-app-${crypto.randomUUID().slice(0, 8)}`
  const route = result.applicationId
    ? `${JOB_ASSISTANT_ROUTE}?tab=pipeline&app=${encodeURIComponent(result.applicationId)}`
    : `${JOB_ASSISTANT_ROUTE}?tab=review`
  notificationActions.set(notifId, { route })

  const message = result.reviewRequired
    ? `${title} at ${company} (${confidence}% confidence) — review to confirm.`
    : `${title} at ${company} · ${confirmed ? 'Confirmed' : 'Submitted'} (${confidence}% confidence)`

  chrome.notifications.create(
    notifId,
    {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: result.reviewRequired ? 'Possible job application detected' : 'Job application detected!',
      message,
      buttons: [{ title: 'View Application' }, { title: 'Dismiss' }],
      priority: 1,
    },
    () => {
      void chrome.runtime.lastError
    },
  )
}

async function sendEventToBackend(
  event: NormalizedBrowserEvent,
): Promise<{
  applicationId: string | null
  reviewRequired: boolean
  queuedOffline: boolean
  status: string
}> {
  // Built once per send: a retry of the same event reuses the same eventId and sequence.
  const outbound = buildOutboundEvent(event as unknown as Record<string, unknown>)
  const pub = getPublicState()
  if (pub.connection !== 'authenticated') {
    if (
      event.eventType === 'CONFIRMATION_DETECTED' ||
      event.eventType === 'APPLICATION_SUBMITTED' ||
      event.eventType === 'USER_CONFIRMED_SAVE'
    ) {
      await enqueueOutbox({
        idempotencyKey: event.idempotencyKey,
        path: '/api/v1/ja/application-events',
        method: 'POST',
        body: JSON.stringify(outbound),
      })
      await refreshPublicCounts()
    }
    return { applicationId: null, reviewRequired: false, queuedOffline: true, status: 'queued_offline' }
  }

  try {
    const response = await backendFetch('/api/v1/ja/application-events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': event.idempotencyKey,
      },
      body: JSON.stringify(outbound),
    })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    const body = (await response.json()) as {
      application_id?: string | null
      review_required?: boolean
      status?: string
    }
    return {
      applicationId: body.application_id ?? null,
      reviewRequired: Boolean(body.review_required),
      queuedOffline: false,
      status: body.status ?? 'recorded',
    }
  } catch (error) {
    logger.warn('application event post failed, queueing in outbox', error)
    await enqueueOutbox({
      idempotencyKey: event.idempotencyKey,
      path: '/api/v1/ja/application-events',
      method: 'POST',
      body: JSON.stringify(outbound),
    })
    await refreshPublicCounts()
    return { applicationId: null, reviewRequired: false, queuedOffline: true, status: 'queued_offline' }
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

export function registerJobDetector(): void {
  void restoreTabContexts()
  void syncJobDetectorContentScript()

  // Carry original job listing metadata when user clicks "Apply on company site" (opens new tab)
  chrome.webNavigation?.onCreatedNavigationTarget?.addListener((details) => {
    const parent = tabContexts.get(details.sourceTabId)
    if (parent && parent.job) {
      parentHandoffByTab.set(details.tabId, {
        ...parent.job,
        originalJobUrl: parent.job.originalJobUrl || parent.url,
      })
    }
  })

  chrome.tabs.onRemoved.addListener((tabId) => {
    tabContexts.delete(tabId)
    parentHandoffByTab.delete(tabId)
    void persistTabContexts()
    void clearPersistedSession(tabId)
  })

  chrome.notifications?.onButtonClicked?.addListener((notifId, buttonIndex) => {
    const meta = notificationActions.get(notifId)
    if (!meta) return
    notificationActions.delete(notifId)
    chrome.notifications.clear(notifId)
    if (buttonIndex === 0) {
      void setPanelRouteIntent(meta.route).then(async () => {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
        if (tab?.windowId != null) {
          await openExtensionPanel({ windowId: tab.windowId, tabId: tab.id })
        }
      })
    }
  })

  chrome.notifications?.onClicked?.addListener((notifId) => {
    const meta = notificationActions.get(notifId)
    if (!meta) return
    notificationActions.delete(notifId)
    chrome.notifications.clear(notifId)
    void setPanelRouteIntent(meta.route).then(async () => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
      if (tab?.windowId != null) {
        await openExtensionPanel({ windowId: tab.windowId, tabId: tab.id })
      }
    })
  })

  registerMessageHandler('JOB_DETECTOR_GET_SETTINGS', async () => loadDetectionSettings())

  registerMessageHandler('JOB_DETECTOR_UPDATE_SETTINGS', async (message) => {
    const payload = message as { type: 'JOB_DETECTOR_UPDATE_SETTINGS'; patch: Partial<DetectionSettings> }
    const saved = await saveDetectionSettings(payload.patch)
    await syncJobDetectorContentScript()
    await pushSettingsToOpenTabs(saved)
    // Mirror to backend when authenticated
    if (getPublicState().connection === 'authenticated') {
      void backendFetch('/api/v1/ja/detection-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saved),
      }).catch(() => undefined)
    }
    return saved
  })

  registerMessageHandler('JOB_DETECTOR_GET_TAB_CONTEXT', async (message, sender) => {
    const settings = await loadDetectionSettings()
    const tabId = sender.tab?.id ?? (message as { tabId?: number }).tabId
    if (tabId == null) {
      const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
      const activeId = active?.id
      const activeCtx = activeId != null ? tabContexts.get(activeId) ?? null : null
      return { settings, context: activeCtx, inheritedJob: null, tabId: activeId ?? null }
    }
    const existing = tabContexts.get(tabId)
    const handoff = parentHandoffByTab.get(tabId)
    return {
      settings,
      context: existing ?? null,
      inheritedJob: handoff ?? existing?.job ?? null,
      tabId,
    }
  })

  registerMessageHandler('JOB_DETECTOR_TAB_SNAPSHOT', async (message, sender) => {
    const tabId = sender.tab?.id
    if (tabId == null) return { ok: true }
    const snap = (
      message as {
        snapshot: {
          url: string
          classification: PageClassification
          state: string
          chainStage?: string
          sessionId?: string
          job: Partial<ExtractedJobData>
          originalListingUrl?: string | null
          redirectUrls?: string[]
          confidence: { overallScore: number; submissionConfidence: number }
        }
      }
    ).snapshot
    const prev = tabContexts.get(tabId)
    const merged: TabJobContext = {
      tabId,
      url: snap.url,
      state: snap.state,
      chainStage: snap.chainStage ?? prev?.chainStage,
      sessionId: snap.sessionId ?? prev?.sessionId,
      classification: snap.classification,
      job: mergeJobIntoContext(prev?.job ?? parentHandoffByTab.get(tabId), snap.job),
      confidenceOverall: snap.confidence.overallScore,
      submissionConfidence: snap.confidence.submissionConfidence,
      applicationId: prev?.applicationId ?? null,
      originalListingUrl: snap.originalListingUrl ?? prev?.originalListingUrl ?? null,
      redirectUrls: snap.redirectUrls ?? prev?.redirectUrls ?? [],
      updatedAt: Date.now(),
    }
    tabContexts.set(tabId, merged)
    void persistTabContexts()
    broadcastTabUpdate(merged)
    return { ok: true }
  })

  registerMessageHandler('JOB_DETECTOR_EVENT', async (message, sender) => {
    const payload = message as {
      type: 'JOB_DETECTOR_EVENT'
      event: NormalizedBrowserEvent
      isTopFrame?: boolean
    }
    const event = payload.event
    const tabId = sender.tab?.id
    const settings = await loadDetectionSettings()

    // Merge cross-frame / parent-tab context (e.g. embedded Greenhouse iframe inside company careers page)
    const existingCtx = tabId != null ? tabContexts.get(tabId) : undefined
    const handoff = tabId != null ? parentHandoffByTab.get(tabId) : undefined
    const mergedJob = mergeJobIntoContext(handoff ?? existingCtx?.job, event.job) as ExtractedJobData
    const enrichedEvent: NormalizedBrowserEvent = {
      ...event,
      job: mergedJob,
    }

    if (shouldDeduplicateEvent(enrichedEvent.idempotencyKey, tabId)) {
      return {
        applicationId: existingCtx?.applicationId ?? null,
        reviewRequired: existingCtx?.reviewRequired ?? false,
        queuedOffline: false,
        status: 'deduplicated',
      }
    }

    const result = await sendEventToBackend(enrichedEvent)

    if (tabId != null) {
      const nextCtx: TabJobContext = {
        tabId,
        url: sender.tab?.url || enrichedEvent.job.applicationUrl,
        state: enrichedEvent.state,
        classification: enrichedEvent.classification,
        job: mergedJob,
        confidenceOverall: enrichedEvent.confidence.overallScore,
        submissionConfidence: enrichedEvent.confidence.submissionConfidence,
        applicationId: result.applicationId ?? existingCtx?.applicationId ?? null,
        reviewRequired: result.reviewRequired,
        updatedAt: Date.now(),
      }
      tabContexts.set(tabId, nextCtx)
      void persistTabContexts()
      broadcastTabUpdate(nextCtx)
    }

    maybeNotifySubmission(enrichedEvent, result, settings)
    return result
  })

  registerMessageHandler('JOB_DETECTOR_AI_CLASSIFY', async (message) => {
    if (getPublicState().connection !== 'authenticated') {
      return { classification: null, confidence: 0 }
    }
    const payload = (message as { payload: SanitizedAiPagePayload }).payload
    try {
      const response = await backendFetch('/api/v1/ja/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) return { classification: null, confidence: 0 }
      return (await response.json()) as { classification: PageClassification; confidence: number }
    } catch {
      return { classification: null, confidence: 0 }
    }
  })

  // AI extraction fallback. Only reached when the user enabled AI classification
  // (checked by the content script); the backend task still validates output.
  registerMessageHandler('JOB_DETECTOR_AI_EXTRACT', async (message) => {
    const empty = { title: null, company: null, skills: [] as string[] }
    if (getPublicState().connection !== 'authenticated') return empty
    const text = String((message as { text?: unknown }).text ?? '').slice(0, 8000)
    if (!text.trim()) return empty
    try {
      const response = await backendFetch('/api/v1/ja/extract-job', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, consent: true }),
      })
      if (!response.ok) return empty
      return (await response.json()) as unknown
    } catch {
      return empty
    }
  })

  registerMessageHandler('JOB_DETECTOR_OPEN_PANEL', async (message, sender) => {
    const payload = message as { tab?: string; applicationId?: string | null }
    const params = new URLSearchParams()
    if (payload.tab) params.set('tab', payload.tab)
    if (payload.applicationId) params.set('app', payload.applicationId)
    const route = params.toString() ? `${JOB_ASSISTANT_ROUTE}?${params.toString()}` : JOB_ASSISTANT_ROUTE
    await setPanelRouteIntent(route)
    const windowId = sender.tab?.windowId
    if (windowId != null) {
      await openExtensionPanel({ windowId, tabId: sender.tab?.id })
    }
    return { opened: true }
  })

  registerMessageHandler('JOB_ASSISTANT_EXPORT_EXCEL', async () => {
    const response = await backendFetch('/api/v1/export/applications.xlsx', { method: 'GET' })
    if (!response.ok) {
      const text = await response.text()
      throw new Error(text || `Excel export failed (${response.status})`)
    }
    const buf = await response.arrayBuffer()
    const base64 = arrayBufferToBase64(buf)
    const dateStamp = new Date().toISOString().slice(0, 10)
    const filename = `job-applications-${dateStamp}.xlsx`
    const dataUrl = `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${base64}`
    const downloadId = await chrome.downloads.download({
      url: dataUrl,
      filename,
      saveAs: true,
    })
    return { downloadId, filename }
  })

  registerMessageHandler('JOB_ASSISTANT_GMAIL_CONNECT', async () => {
    const response = await backendFetch('/api/v1/email/gmail/auth-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    if (!response.ok) {
      const text = await response.text()
      throw new Error(text || `Gmail OAuth init failed (${response.status})`)
    }
    const data = (await response.json()) as {
      auth_url: string
      state: string
      configured: boolean
      redirect_uri?: string
    }
    if (!data.configured || !isHttpUrl(data.auth_url)) {
      return { launched: false, configured: false, authUrl: null, redirectUri: null }
    }
    await chrome.tabs.create({ url: data.auth_url })
    return {
      launched: true,
      configured: true,
      authUrl: data.auth_url,
      redirectUri: data.redirect_uri ?? null,
    }
  })
}
