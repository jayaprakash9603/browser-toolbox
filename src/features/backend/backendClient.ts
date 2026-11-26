import { sendMessage } from '@/core/messaging'
import { sendMessageRequired } from '@/core/messaging/requireMessage'
import type {
  BackendHttpResult,
  BackendPublicState,
  BackendRealtimeEvent,
  BackendStreamChunk,
  BackendUploadFile,
} from '@/core/backend'
import { BACKEND_BROADCAST, BACKEND_REALTIME_EVENT, BACKEND_STREAM_PORT } from '@/core/backend'

export async function fetchBackendState(): Promise<BackendPublicState | undefined> {
  return sendMessage<BackendPublicState>({ type: 'BACKEND_GET_STATE' })
}

export async function backendRequest(input: {
  path: string
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  headers?: Record<string, string>
  body?: string
  json?: unknown
  uploadFile?: BackendUploadFile
  responseEncoding?: 'text' | 'base64'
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

export function streamBackendRequest(
  input: {
    path: string
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    headers?: Record<string, string>
    body?: string
    json?: unknown
  },
  onChunk: (chunk: BackendStreamChunk) => void,
): { abort: (reason?: Error) => void; done: Promise<void> } {
  const port = chrome.runtime.connect({ name: BACKEND_STREAM_PORT })
  let settled = false
  let resolveDone = () => {}
  let rejectDone = (_error: Error) => {}
  const done = new Promise<void>((resolve, reject) => {
    resolveDone = resolve
    rejectDone = reject
  })
  const finish = (error?: Error) => {
    if (settled) return
    settled = true
    try {
      port.disconnect()
    } catch {
      /* already closed */
    }
    if (error) rejectDone(error)
    else resolveDone()
  }
  port.onMessage.addListener((raw: unknown) => {
    if (typeof raw !== 'object' || raw === null) return
    const chunk = (raw as { chunk?: BackendStreamChunk }).chunk
    if (!chunk) return
    onChunk(chunk)
    if (chunk.done) finish()
  })
  port.onDisconnect.addListener(() => {
    const message = chrome.runtime.lastError?.message
    finish(message ? new Error(message) : undefined)
  })
  port.postMessage({ type: 'open', ...input })
  return {
    abort: (reason?: Error) => finish(reason),
    done,
  }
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

export function subscribeBackendRealtime(
  listener: (event: BackendRealtimeEvent) => void,
): () => void {
  const onMessage = (
    message: unknown,
    _sender: chrome.runtime.MessageSender,
    _sendResponse: (response?: unknown) => void,
  ) => {
    if (
      typeof message === 'object' &&
      message !== null &&
      (message as { type?: string }).type === BACKEND_REALTIME_EVENT &&
      typeof (message as { event?: unknown }).event === 'string'
    ) {
      const payload = message as { event: string; data: unknown }
      listener({ event: payload.event, data: payload.data })
    }
    return false
  }
  chrome.runtime.onMessage.addListener(onMessage)
  return () => chrome.runtime.onMessage.removeListener(onMessage)
}
