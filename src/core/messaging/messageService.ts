import { createLogger } from '@/core/logging'
import {
  estimatePayloadBytes,
  performanceMetricsEnabled,
  recordPerformanceMetric,
} from '@/core/performance/devMetrics'

import { isExtensionMessage, type ExtensionMessage, type ExtensionResponse } from './types'

const logger = createLogger('messaging')

type MessageHandler = (
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender,
) => Promise<unknown> | unknown

const handlers = new Map<ExtensionMessage['type'], MessageHandler>()

export function registerMessageHandler(type: ExtensionMessage['type'], handler: MessageHandler) {
  if (handlers.has(type)) {
    logger.warn('duplicate message handler', type)
  }
  handlers.set(type, handler)
}

export async function sendMessage<T>(message: ExtensionMessage): Promise<T | undefined> {
  const startedAt = performance.now()
  const metricsEnabled = performanceMetricsEnabled()
  recordPerformanceMetric('message.send.start', {
    type: message.type,
    payloadBytes: metricsEnabled ? estimatePayloadBytes(message) : undefined,
  })
  try {
    const response = (await chrome.runtime.sendMessage(message)) as ExtensionResponse<T> | undefined
    recordPerformanceMetric('message.send.done', {
      type: message.type,
      durationMs: performance.now() - startedAt,
      ok: Boolean(response?.ok),
    })
    if (!response) return undefined
    if (!response.ok) {
      logger.warn('message failed', message.type, response.error)
      return undefined
    }
    return response.data
  } catch (error) {
    recordPerformanceMetric('message.send.error', {
      type: message.type,
      durationMs: performance.now() - startedAt,
    })
    logger.warn('sendMessage error', message.type, error)
    return undefined
  }
}

export function startMessageRouter() {
  chrome.runtime.onMessage.addListener((raw, sender, sendResponse) => {
    if (!isExtensionMessage(raw)) return false
    const handler = handlers.get(raw.type)
    if (!handler) return false
    const startedAt = performance.now()
    const metricsEnabled = performanceMetricsEnabled()
    recordPerformanceMetric('message.handle.start', {
      type: raw.type,
      payloadBytes: metricsEnabled ? estimatePayloadBytes(raw) : undefined,
    })
    Promise.resolve()
      .then(() => handler(raw, sender))
      .then((data) => {
        recordPerformanceMetric('message.handle.done', {
          type: raw.type,
          durationMs: performance.now() - startedAt,
          ok: true,
        })
        sendResponse({ ok: true, data } satisfies ExtensionResponse)
      })
      .catch((error: unknown) => {
        recordPerformanceMetric('message.handle.error', {
          type: raw.type,
          durationMs: performance.now() - startedAt,
          ok: false,
        })
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : 'unknown error',
        } satisfies ExtensionResponse)
      })
    return true
  })
}
