import { allowedCaller, handleWorkerMessage } from '@msim/background/bridge'
import { readRequest } from '@msim/shared/messages'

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
  if (request?.type === 'tab-capture') return handleTabCapture(sender)
  if (request?.type === 'set-csp-mode') return { ok: true }
  return undefined
}
