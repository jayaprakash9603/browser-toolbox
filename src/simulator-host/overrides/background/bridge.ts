import { acquireOffscreen, releaseOffscreen } from '@/chrome/background/offscreen'
import { DebuggerThrottle } from '@msim/simulator/debugger-throttle'
import { syncUserAgentRules } from '@msim/simulator/dynamic-rules'
import { hostAllowed } from '@msim/shared/inline'
import {
  isBridgeMessage,
  type BridgeRequest,
  type BridgeResponse,
  type OffscreenEventMessage,
} from '@msim/shared/bridge'
import {
  isOffscreenOut,
  type OffscreenGo,
  type OffscreenOut,
  type OffscreenStart,
  type OffscreenStop,
} from '@msim/shared/offscreen'
import { readSettings } from '@msim/storage/simulator-store'

const OFFSCREEN_OWNER = 'msim-record'

const throttles = new Map<number, DebuggerThrottle>()

export async function allowedCaller(sender: chrome.runtime.MessageSender): Promise<boolean> {
  if (sender.id !== chrome.runtime.id) return false
  if ((sender.url ?? '').startsWith(chrome.runtime.getURL(''))) return true
  try {
    const host = new URL(sender.url ?? sender.tab?.url ?? '').hostname
    const settings = await readSettings()
    return settings.inline.enabled && hostAllowed(host, settings.inline.hosts)
  } catch {
    return false
  }
}

function tabOf(sender: chrome.runtime.MessageSender): number | null {
  return sender.tab?.id ?? null
}

async function pushThrottleLost(tabId: number, reason: string): Promise<void> {
  const event = { __bridgeEvent: { type: 'throttle-lost', reason } }
  await chrome.tabs.sendMessage(tabId, event).catch(() => undefined)
  await chrome.runtime.sendMessage(event).catch(() => undefined)
}

async function run(
  request: BridgeRequest,
  sender: chrome.runtime.MessageSender,
): Promise<BridgeResponse> {
  switch (request.type) {
    case 'rules-sync': {
      await syncUserAgentRules(request.devices, request.language)
      return { ok: true }
    }
    case 'throttle-start': {
      const tabId = tabOf(sender)
      if (tabId === null) return { ok: false, error: 'Only a tab can be slowed.' }
      throttles.get(tabId)?.stop()
      const throttle = new DebuggerThrottle((reason) => {
        throttles.delete(tabId)
        void pushThrottleLost(
          tabId,
          reason === 'canceled_by_user'
            ? "Images, styles and scripts are no longer slowed, because Chrome's debugging bar was closed."
            : 'Images, styles and scripts are no longer slowed, because Chrome stopped the debugger.',
        )
      })
      try {
        await throttle.start(tabId)
      } catch {
        return {
          ok: false,
          error:
            "Images, styles and scripts can't be slowed, because Chrome's debugger couldn't attach. DevTools may already be open on this tab.",
        }
      }
      throttles.set(tabId, throttle)
      return { ok: true }
    }
    case 'throttle-update': {
      const tabId = tabOf(sender)
      const throttle = tabId === null ? undefined : throttles.get(tabId)
      if (!throttle) return { ok: false, error: 'Not slowing this tab.' }
      throttle.update(request.networks)
      return { ok: true }
    }
    case 'throttle-stop': {
      const tabId = tabOf(sender)
      if (tabId === null) return { ok: true }
      const throttle = throttles.get(tabId)
      throttles.delete(tabId)
      await throttle?.stop()
      return { ok: true }
    }
    case 'capture-visible': {
      const windowId = sender.tab?.windowId
      if (windowId === undefined) return { ok: false, error: 'No tab to capture.' }
      try {
        const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' })
        return { ok: true, dataUrl }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    }
    case 'tab-info': {
      return {
        ok: true,
        tabId: sender.tab?.id ?? null,
        windowId: sender.tab?.windowId ?? null,
        url: sender.tab?.url ?? null,
      }
    }
    case 'download-save': {
      try {
        const downloadId = await chrome.downloads.download({
          url: request.dataUrl,
          filename: request.name,
          saveAs: false,
        })
        return { ok: true, downloadId: downloadId ?? null }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    }
    case 'permission-check': {
      const granted = await chrome.permissions.contains({ permissions: [request.permission] })
      return { ok: true, granted }
    }
    case 'offscreen-start': {
      const tabId = tabOf(sender)
      if (tabId === null) return { ok: false, error: 'Only a tab can be recorded.' }
      const id = crypto.randomUUID()
      try {
        await ensureOffscreen()
        const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId })
        offscreenSessions.set(id, { tabId })
        const ready = waitForOffscreen(id)
        const start: OffscreenStart = {
          __offscreen: 'start',
          id,
          streamId,
          rect: request.rect,
          viewport: request.viewport,
          dpr: request.dpr,
          fps: request.fps,
        }
        await chrome.runtime.sendMessage(start)
        const error = await ready
        if (error) {
          offscreenSessions.delete(id)
          return { ok: false, error }
        }
        return { ok: true, id }
      } catch (error) {
        offscreenSessions.delete(id)
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    }
    case 'offscreen-go': {
      const message: OffscreenGo = { __offscreen: 'go', id: request.id }
      await chrome.runtime.sendMessage(message).catch(() => undefined)
      return { ok: true }
    }
    case 'offscreen-stop': {
      const message: OffscreenStop = { __offscreen: 'stop', id: request.id }
      await chrome.runtime.sendMessage(message).catch(() => undefined)
      return { ok: true }
    }
  }
}

const offscreenSessions = new Map<string, { tabId: number }>()
const offscreenReady = new Map<string, (error: string | null) => void>()

async function ensureOffscreen(): Promise<void> {
  await acquireOffscreen(OFFSCREEN_OWNER)
}

function waitForOffscreen(id: string): Promise<string | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      offscreenReady.delete(id)
      resolve("The recorder didn't start in time.")
    }, 10_000)
    offscreenReady.set(id, (error) => {
      clearTimeout(timer)
      offscreenReady.delete(id)
      resolve(error)
    })
  })
}

function relayOffscreen(message: OffscreenOut): void {
  if (message.__offscreenOut === 'ready' || message.__offscreenOut === 'error') {
    const ready = offscreenReady.get(message.id)
    if (ready) ready(message.__offscreenOut === 'error' ? message.error : null)
  }
  const session = offscreenSessions.get(message.id)
  const event: OffscreenEventMessage = { __offscreenEvent: message }
  if (session) void chrome.tabs.sendMessage(session.tabId, event).catch(() => undefined)
  void chrome.runtime.sendMessage(event).catch(() => undefined)
  if (message.__offscreenOut === 'done' || message.__offscreenOut === 'error') {
    offscreenSessions.delete(message.id)
    if (offscreenSessions.size === 0) void releaseOffscreen(OFFSCREEN_OWNER)
  }
}

export type BridgeDispatch = { handled: true; response?: BridgeResponse } | { handled: false }

export async function handleWorkerMessage(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<BridgeDispatch> {
  if (isOffscreenOut(raw) && sender.url?.startsWith(chrome.runtime.getURL('offscreen.html'))) {
    relayOffscreen(raw)
    return { handled: true }
  }
  if (!isBridgeMessage(raw)) return { handled: false }
  if (!(await allowedCaller(sender))) {
    return { handled: true, response: { ok: false, error: 'Not allowed from here.' } }
  }
  try {
    return { handled: true, response: await run(raw.__bridge, sender) }
  } catch (error) {
    return {
      handled: true,
      response: { ok: false, error: error instanceof Error ? error.message : String(error) },
    }
  }
}

export function registerBridge(): void {
  chrome.runtime.onMessage.addListener((raw, sender, sendResponse) => {
    void handleWorkerMessage(raw, sender).then((result) => {
      if (result.handled && result.response !== undefined) sendResponse(result.response)
    })
    if (isOffscreenOut(raw) && sender.url?.startsWith(chrome.runtime.getURL('offscreen.html'))) {
      return false
    }
    return isBridgeMessage(raw)
  })
}
