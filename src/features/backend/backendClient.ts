import { sendMessage } from '@/core/messaging'
import { sendMessageRequired } from '@/core/messaging/requireMessage'
import type { BackendHttpResult, BackendPublicState, BackendStreamChunk } from '@/core/backend'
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

export async function openBackendStream(input: {
  streamId: string
  path: string
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  headers?: Record<string, string>
  body?: string
  json?: unknown
}): Promise<{ streamId: string }> {
  return sendMessageRequired<{ streamId: string }>({
    type: 'BACKEND_STREAM_OPEN',
    streamId: input.streamId,
    path: input.path,
    method: input.method,
    headers: input.headers,
    body: input.body,
    json: input.json,
  })
}

export async function abortBackendStream(streamId: string): Promise<void> {
  await sendMessage({ type: 'BACKEND_STREAM_ABORT', streamId })
}

export function subscribeBackendStreamChunks(
  streamId: string,
  listener: (chunk: BackendStreamChunk) => void,
): () => void {
  const onMessage = (
    message: unknown,
    _sender: chrome.runtime.MessageSender,
    _sendResponse: (response?: unknown) => void,
  ) => {
    if (typeof message !== 'object' || message === null) return false
    if ((message as { type?: string }).type !== 'BACKEND_STREAM_CHUNK') return false
    const chunk = (message as { chunk?: BackendStreamChunk }).chunk
    if (!chunk || chunk.streamId !== streamId) return false
    listener(chunk)
    return false
  }
  chrome.runtime.onMessage.addListener(onMessage)
  return () => chrome.runtime.onMessage.removeListener(onMessage)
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
