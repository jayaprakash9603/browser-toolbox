import { hasActiveSmartReplyRule, type WhatsappPlusState } from '@/core/sites/whatsapp'

import { postToMain } from '../bridge'

type WppEvents = {
  ev: { on: (e: string, fn: (...a: unknown[]) => void) => void; off: (e: string, fn: (...a: unknown[]) => void) => void }
}

let smartRepliesStop: (() => void) | null = null

export function startSmartReplies(state: WhatsappPlusState): void {
  stopSmartReplies()
  const api = (window as Window & { WPP?: WppEvents }).WPP
  if (!api || !hasActiveSmartReplyRule(state.data.smartReplies)) return

  const onNewMessage = (msg: unknown) => postToMain('incomingMessage', msg)
  api.ev.on('chat.new_message', onNewMessage)
  smartRepliesStop = () => api.ev.off('chat.new_message', onNewMessage)
}

export function stopSmartReplies(): void {
  smartRepliesStop?.()
  smartRepliesStop = null
}
