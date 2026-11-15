import { allowedCaller, handleWorkerMessage } from '@msim/background/bridge'
import { readRequest } from '@msim/shared/messages'

import { openSimulatorForTab, resolveSimulatorTab } from './openSimulator'
import { handleOverlayAction } from './overlayService'

async function handleTabCapture(
  sender: chrome.runtime.MessageSender,
): Promise<{ ok: true; streamId?: string } | { ok: false; error: string }> {
  if (sender.id !== chrome.runtime.id || sender.tab?.id === undefined) {
    return { ok: false, error: 'Not from the simulator.' }
  }
  if (!(await allowedCaller(sender))) {
    return { ok: false, error: 'Not from the simulator.' }
  }
  try {
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: sender.tab.id })
    return { ok: true, streamId }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export async function dispatchMsimRuntimeMessage(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  const bridge = await handleWorkerMessage(raw, sender)
  if (bridge.handled) return bridge.response
  const request = readRequest(raw)
  if (!request) return undefined
  if (request.type === 'tab-capture') return handleTabCapture(sender)
  if (request.type === 'set-csp-mode') return { ok: true }
  if (request.type === 'get-active-url') {
    const tab = await resolveSimulatorTab(sender.tab)
    return { ok: true, url: tab?.url ?? '' }
  }
  if (request.type === 'overlay-closed') {
    return handleOverlayAction({ type: 'SIMULATOR_OVERLAY_ACTION', action: 'closed' }, sender)
  }
  if (request.type === 'open-simulator') {
    const result = await openSimulatorForTab(sender.tab, { url: request.url, replace: true })
    return { ok: true, opened: result.opened }
  }
  if (request.type === 'open-full-screen' || request.type === 'open-full-in-page') {
    const tab =
      request.type === 'open-full-screen' && request.tabId != null
        ? await chrome.tabs.get(request.tabId).catch(() => sender.tab)
        : sender.tab
    const result = await openSimulatorForTab(tab, { url: tab?.url, replace: true })
    return { ok: true, opened: result.opened }
  }
  return undefined
}
