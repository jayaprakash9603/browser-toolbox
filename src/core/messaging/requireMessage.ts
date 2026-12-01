import { parseBackendProblem } from '@/core/backend/problem'
import type { ExtensionMessage, ExtensionResponse } from './types'

function fallbackError(type: string): string {
  if (type === 'BACKEND_LOGIN' || type === 'BACKEND_GOOGLE_LOGIN') {
    return 'Sign-in failed. Save & connect your backend URL first, then try again.'
  }
  if (type === 'BACKEND_CONFIGURE') {
    return 'Could not save the backend URL. Allow host access when prompted, then try again.'
  }
  return `${type} failed`
}

/** Like {@link sendMessage}, but throws when the worker returns an error or no payload. */
export async function sendMessageRequired<T>(message: ExtensionMessage): Promise<T> {
  try {
    const response = (await chrome.runtime.sendMessage(message)) as ExtensionResponse<T> | undefined
    if (!response?.ok) {
      const detail = typeof response?.error === 'string' ? response.error.trim() : ''
      throw new Error(detail ? parseBackendProblem(detail).detail : fallbackError(message.type))
    }
    return response.data as T
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Receiving end does not exist')) {
      throw error
    }
    throw new Error(fallbackError(message.type))
  }
}