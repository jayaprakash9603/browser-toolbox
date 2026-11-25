import { useCallback, useState } from 'react'

import { ChatComposer } from '@/features/ai-chat/ChatComposer'
import { ChatTranscript, type ChatBubble } from '@/features/ai-chat/ChatTranscript'
import {
  abortBackendStream,
  openBackendStream,
  subscribeBackendStreamChunks,
} from '@/features/backend/backendClient'
import { useAuth, useBackend } from '@/features/backend/hooks'
import type { BackendStreamChunk } from '@/core/backend'

const STREAM_TIMEOUT_MS = 180_000

function newId(): string {
  return crypto.randomUUID()
}

function asRecord(data: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(data)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function statusLabel(chunk: BackendStreamChunk): string | undefined {
  const payload = asRecord(chunk.data)
  const label = payload?.label
  if (typeof label === 'string' && label.trim()) return label
  const phase = payload?.phase
  if (phase === 'thinking') return 'Calling the local model…'
  if (phase === 'generating') return 'Writing…'
  return undefined
}

function tokenText(chunk: BackendStreamChunk): string {
  const payload = asRecord(chunk.data)
  const text = payload?.text ?? payload?.token
  return typeof text === 'string' ? text : ''
}

function errorText(chunk: BackendStreamChunk): string {
  const payload = asRecord(chunk.data)
  const message = payload?.message
  if (typeof message === 'string' && message.trim()) return message
  return chunk.data.trim() || 'Chat is unavailable right now.'
}

export function ChatWorkspace() {
  const { request } = useBackend()
  const { account } = useAuth()
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatBubble[]>([])
  const [busy, setBusy] = useState(false)

  const ensureConversation = useCallback(async () => {
    if (conversationId) return conversationId
    const created = await request({ path: '/api/v1/chat/conversations', method: 'POST', json: {} })
    if (!created || created.status >= 400) throw new Error('Could not start conversation.')
    const body = JSON.parse(created.body) as { id: string }
    setConversationId(body.id)
    return body.id
  }, [conversationId, request])

  const send = async (raw?: string) => {
    const content = (raw ?? input).trim()
    if (!content || busy) return
    setBusy(true)
    setInput('')
    const userId = newId()
    const assistantId = newId()
    const streamId = newId()
    setMessages((prev) => [
      ...prev,
      { id: userId, role: 'user', content },
      {
        id: assistantId,
        role: 'assistant',
        content: '',
        pending: true,
        status: 'Sending…',
      },
    ])

    const patchAssistant = (patch: Partial<ChatBubble>) => {
      setMessages((prev) =>
        prev.map((message) => (message.id === assistantId ? { ...message, ...patch } : message)),
      )
    }

    let unsubscribe: () => void = () => {}
    let timer = 0
    try {
      const id = await ensureConversation()
      const finished = new Promise<void>((resolve, reject) => {
        let settled = false
        const finish = (error?: Error) => {
          if (settled) return
          settled = true
          if (error) reject(error)
          else resolve()
        }
        timer = window.setTimeout(() => {
          void abortBackendStream(streamId)
          finish(new Error('The local model is taking too long. Try again in a moment.'))
        }, STREAM_TIMEOUT_MS)
        unsubscribe = subscribeBackendStreamChunks(streamId, (chunk) => {
          if (chunk.event === 'status') {
            const label = statusLabel(chunk)
            if (label) patchAssistant({ status: label, pending: true })
            return
          }
          if (chunk.event === 'token') {
            const piece = tokenText(chunk)
            if (!piece) return
            setMessages((prev) =>
              prev.map((message) =>
                message.id === assistantId
                  ? {
                      ...message,
                      content: `${message.content}${piece}`,
                      pending: true,
                      status: undefined,
                    }
                  : message,
              ),
            )
            return
          }
          if (chunk.event === 'error') {
            patchAssistant({
              content: errorText(chunk),
              pending: false,
              error: true,
              status: undefined,
            })
            return
          }
          if (chunk.event === 'message_end' || chunk.done) {
            setMessages((prev) =>
              prev.map((message) => {
                if (message.id !== assistantId) return message
                if (message.error) return { ...message, pending: false, status: undefined }
                return {
                  ...message,
                  pending: false,
                  status: undefined,
                  content: message.content || 'I could not generate a reply.',
                }
              }),
            )
            finish()
          }
        })
      })
      await openBackendStream({
        streamId,
        path: `/api/v1/chat/conversations/${id}/messages`,
        method: 'POST',
        json: { content },
      })
      await finished
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Chat is unavailable right now.'
      patchAssistant({ content: detail, pending: false, error: true, status: undefined })
    } finally {
      window.clearTimeout(timer)
      unsubscribe()
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <ChatTranscript
        messages={messages}
        busy={busy}
        account={account}
        onSuggestion={(text) => void send(text)}
      />
      <ChatComposer value={input} busy={busy} onChange={setInput} onSend={() => void send()} />
    </div>
  )
}
