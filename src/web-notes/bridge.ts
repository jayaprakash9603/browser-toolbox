import { WEB_NOTES_HOST_SOURCE, WEB_NOTES_MESSAGE_SOURCE, type WebNoteHitRect } from '@/core/webNotes'

export function postToHost(action: string, payload?: Record<string, unknown>, rects?: WebNoteHitRect[]): void {
  window.parent.postMessage(
    { source: WEB_NOTES_MESSAGE_SOURCE, action, payload, rects },
    '*',
  )
}

export function onHostMessage(handler: (action: string, payload: Record<string, unknown>) => void): () => void {
  const listener = (event: MessageEvent) => {
    const data = event.data as { source?: string; action?: string; payload?: Record<string, unknown> } | null
    if (!data || data.source !== WEB_NOTES_HOST_SOURCE || !data.action) return
    handler(data.action, data.payload ?? {})
  }
  window.addEventListener('message', listener)
  return () => window.removeEventListener('message', listener)
}
