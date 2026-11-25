import { sendMessage } from '@/core/messaging'
import type { BackendHttpResult, BackendPublicState } from '@/core/backend'
import { BACKEND_BROADCAST } from '@/core/backend'

export async function fetchBackendState(): Promise<BackendPublicState | undefined> {
  return sendMessage<BackendPublicState>({ type: 'BACKEND_GET_STATE' })
}

export async function backendRequest(input: {
  path: string
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  headers?: Record<string, string>
  body?: string
  json?: unknown
  idempotencyKey?: string
}): Promise<BackendHttpResult | undefined> {
  return sendMessage<BackendHttpResult>({ type: 'BACKEND_REQUEST', ...input })
}

export function subscribeBackendBroadcast(
  listener: (state: BackendPublicState) => void,
): () => void {
  const onMessage = (
    message: unknown,
    _sender: chrome.runtime.MessageSender,
    _sendResponse: (response?: unknown) => void,
  ) => {
    if (
      typeof message === 'object' &&
      message !== null &&
      (message as { type?: string }).type === BACKEND_BROADCAST &&
      (message as { state?: BackendPublicState }).state
    ) {
      listener((message as { state: BackendPublicState }).state)
    }
    return false
  }
  chrome.runtime.onMessage.addListener(onMessage)
  return () => chrome.runtime.onMessage.removeListener(onMessage)
}