import {
  ATS_OVERLAY_ACTION_MESSAGE,
  ATS_OVERLAY_ACTIONS,
  ATS_OVERLAY_EVENT_MESSAGE,
  checkAtsSelection,
  type AtsOverlayAction,
  type AtsOverlayEvent,
  type AtsOverlayLabels,
} from '@/core/ats-keywords/contract'
import { BACKEND_BROADCAST } from '@/core/backend'
import { getChromeMessage } from '@/core/i18n/chromeMessages'
import { createLogger } from '@/core/logging'
import { isFeatureEnabled, type AvailabilityContext } from '@/core/registry/availability'

import { getPublicState } from '../backend/runtime'
import { mountAtsOverlay } from './overlay'
import { streamAtsKeywords } from './stream'

const logger = createLogger('ats-keywords')

export const ATS_KEYWORDS_MENU_ID = 'toolbox.jobAssistant.atsKeywords'
export const ATS_KEYWORDS_FEATURE = 'job_assistant.ats_keywords'

interface AtsSession {
  tabId: number
  frameId: number
  text: string
  controller: AbortController | null
}

/** In-memory only: selections are never persisted, and MV3 suspension ends the session cleanly. */
const sessions = new Map<string, AtsSession>()

function availabilityContext(): AvailabilityContext {
  const state = getPublicState()
  return {
    connection: state.connection,
    manifest: state.manifest,
    session: state.session,
    disabledModules: new Set(state.settings.disabledModules),
  }
}

/** Backend-advertised availability only; the local menu toggle is checked by the menu builder. */
export function isAtsKeywordsFeatureAvailable(): boolean {
  return isFeatureEnabled(availabilityContext(), Date.now(), ATS_KEYWORDS_FEATURE)
}

export function buildAtsKeywordMenus(
  create: (properties: chrome.contextMenus.CreateProperties) => void,
): void {
  if (!isAtsKeywordsFeatureAvailable()) return
  create({
    id: ATS_KEYWORDS_MENU_ID,
    parentId: 'toolbox.root',
    title: getChromeMessage('contextMenuAtsKeywords'),
    contexts: ['selection'],
  })
}

function buildLabels(): AtsOverlayLabels {
  return {
    title: getChromeMessage('atsOverlayTitle'),
    disclaimer: getChromeMessage('atsOverlayDisclaimer'),
    privacy: getChromeMessage('atsOverlayPrivacy'),
    connecting: getChromeMessage('atsOverlayConnecting'),
    keywordsFound: getChromeMessage('atsOverlayKeywordsFound'),
    done: getChromeMessage('atsOverlayDone'),
    stop: getChromeMessage('atsOverlayStop'),
    close: getChromeMessage('atsOverlayClose'),
    copy: getChromeMessage('atsOverlayCopy'),
    copyAll: getChromeMessage('atsOverlayCopyAll'),
    copied: getChromeMessage('atsOverlayCopied'),
    retry: getChromeMessage('atsOverlayRetry'),
    cancelled: getChromeMessage('atsOverlayCancelled'),
    stalled: getChromeMessage('atsOverlayStalled'),
    empty: getChromeMessage('atsOverlayEmpty'),
    tooLong: getChromeMessage('atsOverlayTooLong'),
    emptySelection: getChromeMessage('atsOverlayEmptySelection'),
    signIn: getChromeMessage('atsOverlaySignIn'),
    interrupted: getChromeMessage('atsOverlayInterrupted'),
    categories: {
      technical_skill: getChromeMessage('atsCategoryTechnicalSkill'),
      tool: getChromeMessage('atsCategoryTool'),
      domain: getChromeMessage('atsCategoryDomain'),
      qualification: getChromeMessage('atsCategoryQualification'),
      other: getChromeMessage('atsCategoryOther'),
    },
  }
}

async function mountOverlay(
  sessionId: string,
  tabId: number,
  frameId: number,
  labels: AtsOverlayLabels,
): Promise<boolean> {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      func: mountAtsOverlay,
      args: [sessionId, labels],
    })
    return results[0]?.result === true
  } catch (error) {
    // Restricted pages (browser UI, store pages, PDF viewers) reject injection.
    logger.warn('ats overlay could not be mounted on this page', error)
    return false
  }
}

interface OverlayTarget {
  tabId: number
  frameId: number
}

function sendToOverlay(sessionId: string, target: OverlayTarget, event: AtsOverlayEvent): void {
  chrome.tabs
    .sendMessage(
      target.tabId,
      { type: ATS_OVERLAY_EVENT_MESSAGE, sessionId, event },
      { frameId: target.frameId },
    )
    .catch(() => {
      // The frame navigated or was removed: stop the work, nothing is shown anymore.
      endSession(sessionId, false)
    })
}

function endSession(sessionId: string, notify: boolean): void {
  const session = sessions.get(sessionId)
  if (!session) return
  session.controller?.abort()
  session.controller = null
  sessions.delete(sessionId)
  if (notify) sendToOverlay(sessionId, session, { kind: 'dismiss' })
}

function runSession(sessionId: string): void {
  const session = sessions.get(sessionId)
  if (!session) return
  session.controller?.abort()
  const controller = new AbortController()
  session.controller = controller
  const emit = (event: AtsOverlayEvent) => {
    if (sessions.get(sessionId) !== session || controller.signal.aborted) return
    if (event.kind === 'complete' || event.kind === 'error') session.controller = null
    sendToOverlay(sessionId, session, event)
  }
  void streamAtsKeywords({ text: session.text, signal: controller.signal, emit })
}

/** Menu click: validate the selection, check availability again, then mount the overlay in the originating frame. */
export async function handleAtsKeywordsMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab,
): Promise<void> {
  const tabId = tab?.id
  const frameId = info.frameId
  if (tabId == null || frameId == null) return
  if (!isAtsKeywordsFeatureAvailable()) return

  const sessionId = crypto.randomUUID()
  const labels = buildLabels()
  const selection = checkAtsSelection(info.selectionText)
  const signedIn = getPublicState().connection === 'authenticated'

  let initial: { text: string } | null = null
  let message: string | null = null
  if (!signedIn) message = labels.signIn
  else if (!selection.ok) message = selection.reason === 'too_long' ? labels.tooLong : labels.emptySelection
  else initial = { text: selection.text }

  const mounted = await mountOverlay(sessionId, tabId, frameId, labels)
  if (!mounted) return

  if (!initial) {
    // Guests and invalid selections get a clear message; no request and no text is kept.
    sendToOverlay(sessionId, { tabId, frameId }, {
      kind: 'error',
      message: message ?? labels.interrupted,
    })
    return
  }

  sessions.set(sessionId, { tabId, frameId, text: initial.text, controller: null })
  runSession(sessionId)
}

function isOverlayAction(message: unknown): message is {
  type: string
  sessionId: string
  action: AtsOverlayAction
} {
  if (!message || typeof message !== 'object') return false
  const data = message as { type?: unknown; sessionId?: unknown; action?: unknown }
  return (
    data.type === ATS_OVERLAY_ACTION_MESSAGE &&
    typeof data.sessionId === 'string' &&
    typeof data.action === 'string' &&
    (ATS_OVERLAY_ACTIONS as readonly string[]).includes(data.action)
  )
}

/**
 * Handles overlay buttons. The sender must be the exact tab and frame that owns the session, so a
 * page script or another frame cannot drive someone else's request.
 */
function handleOverlayAction(message: unknown, sender: chrome.runtime.MessageSender): void {
  if (!isOverlayAction(message)) return
  const session = sessions.get(message.sessionId)
  if (!session || sender.tab?.id !== session.tabId || sender.frameId !== session.frameId) return
  const sessionId = message.sessionId

  if (message.action === 'stop') {
    session.controller?.abort()
    session.controller = null
    sendToOverlay(sessionId, session, { kind: 'cancelled' })
  } else if (message.action === 'retry') {
    if (!session.text) return
    sendToOverlay(sessionId, session, { kind: 'reset' })
    runSession(sessionId)
  } else {
    endSession(sessionId, false)
  }
}

/** Ends sessions for a tab (navigation or close) and tells the overlay to remove itself. */
function endSessionsForTab(tabId: number): void {
  for (const [sessionId, session] of [...sessions]) {
    if (session.tabId === tabId) endSession(sessionId, true)
  }
}

/** Backend lost, logged out or feature disabled: stop everything and dismiss overlays. */
function endAllSessionsIfUnavailable(): void {
  if (isAtsKeywordsFeatureAvailable() && getPublicState().connection === 'authenticated') return
  for (const sessionId of [...sessions.keys()]) endSession(sessionId, true)
}

export function registerAtsKeywordSessions(): void {
  chrome.runtime.onMessage.addListener((message, sender) => {
    handleOverlayAction(message, sender)
    return false
  })
  chrome.runtime.onMessage.addListener((message) => {
    if (
      message &&
      typeof message === 'object' &&
      (message as { type?: unknown }).type === BACKEND_BROADCAST
    ) {
      endAllSessionsIfUnavailable()
    }
    return false
  })
  chrome.tabs.onRemoved.addListener((tabId) => endSessionsForTab(tabId))
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.url !== undefined || changeInfo.status === 'loading') endSessionsForTab(tabId)
  })
}

/** Rebuilds menus when backend availability changes, so the menu appears and disappears with it. */
export function bindAtsKeywordMenuRebuild(rebuild: () => void | Promise<void>): void {
  chrome.runtime.onMessage.addListener((message) => {
    if (
      message &&
      typeof message === 'object' &&
      (message as { type?: unknown }).type === BACKEND_BROADCAST
    ) {
      void rebuild()
    }
    return false
  })
}
