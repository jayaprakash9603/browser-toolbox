import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'

import { parseBackendProblem, type BackendHttpResult, type BackendStreamChunk } from '@/core/backend'
import { sendMessageRequired } from '@/core/messaging/requireMessage'
import { ChatComposer } from '@/features/ai-chat/ChatComposer'
import { ChatHistoryRail, type ChatConversation } from '@/features/ai-chat/ChatHistoryRail'
import { ChatTranscript, type ChatBubble } from '@/features/ai-chat/ChatTranscript'
import { streamBackendRequest } from '@/features/backend/backendClient'
import { useAuth } from '@/features/backend/hooks'

const CONVERSATIONS_QUERY = ['chat', 'conversations'] as const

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

function statusLabel(chunk: BackendStreamChunk): string | undefined {
  const payload = asRecord(chunk.data)
  const label = payload?.label
  if (typeof label === 'string' && label.trim()) return label
  if (payload?.phase === 'searching') return 'Searching Browser Tool Box knowledge…'
  if (payload?.phase === 'thinking') return 'Loading the local model…'
  if (payload?.phase === 'generating') return 'Writing…'
  return undefined
}

export function ChatWorkspace({ railClassName }: { railClassName?: string } = {}) {
  const { account } = useAuth()
  const queryClient = useQueryClient()
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatBubble[]>([])
  const [busy, setBusy] = useState(false)
  const conversationsQuery = useQuery({
    queryKey: CONVERSATIONS_QUERY,
    queryFn: async () => {
      const result = await sendMessageRequired<BackendHttpResult>({
        type: 'BACKEND_REQUEST',
        path: '/api/v1/chat/conversations',
        method: 'GET',
      })
      const rows = JSON.parse(result.body) as ChatConversation[]
      return Array.isArray(rows) ? rows : []
    },
  })
  const conversations = conversationsQuery.data ?? []
  const refreshConversations = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: CONVERSATIONS_QUERY })
  }, [queryClient])

  const startNewChat = useCallback(() => {
    if (busy) return
    setConversationId(null)
    setMessages([])
    setInput('')
  }, [busy])

  const openConversation = useCallback(
    async (id: string) => {
      if (busy || id === conversationId) return
      const result = await sendMessageRequired<BackendHttpResult>({
        type: 'BACKEND_REQUEST',
        path: `/api/v1/chat/conversations/${id}/messages`,
        method: 'GET',
      })
      const rows = JSON.parse(result.body) as Array<{
        id: string
        role: string
        content: string
      }>
      setConversationId(id)
      setMessages(
        (Array.isArray(rows) ? rows : [])
          .filter((row) => row.role === 'user' || row.role === 'assistant')
          .map((row) => ({
            id: row.id,
            role: row.role as 'user' | 'assistant',
            content: row.content,
          })),
      )
    },
    [busy, conversationId],
  )

  const ensureConversation = useCallback(async () => {
    if (conversationId) return conversationId
    const created = await sendMessageRequired<BackendHttpResult>({
      type: 'BACKEND_REQUEST',
      path: '/api/v1/chat/conversations',
      method: 'POST',
      json: {},
    })
    const body = JSON.parse(created.body) as ChatConversation
    if (!body.id) throw new Error('Could not start conversation.')
    setConversationId(body.id)
    queryClient.setQueryData<ChatConversation[]>(CONVERSATIONS_QUERY, (prev) => [
      body,
      ...(prev ?? []).filter((row) => row.id !== body.id),
    ])
    return body.id
  }, [conversationId, queryClient])

  const send = async (raw?: string) => {
    const content = (raw ?? input).trim()
    if (!content || busy) return
    setBusy(true)
    setInput('')
    const userId = newId()
    const assistantId = newId()
    setMessages((prev) => [
      ...prev,
      { id: userId, role: 'user', content },
      {
        id: assistantId,
        role: 'assistant',
        content: '',
        pending: true,
        status: 'Searching Browser Tool Box knowledge…',
      },
    ])

    const patchAssistant = (patch: Partial<ChatBubble>) => {
      setMessages((prev) =>
        prev.map((message) => (message.id === assistantId ? { ...message, ...patch } : message)),
      )
    }

    let queued = ''
    let shown = ''
    let frame = 0
    const flushTokens = () => {
      frame = 0
      if (!queued) return
      shown += queued
      queued = ''
      const next = shown
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId
            ? { ...message, content: next, pending: true, status: undefined }
            : message,
        ),
      )
    }

    let abortStream = (_reason?: Error) => {}
    let timer = 0
    try {
      const id = await ensureConversation()
      const stream = streamBackendRequest(
        {
          path: `/api/v1/chat/conversations/${id}/messages`,
          method: 'POST',
          json: { content },
        },
        (chunk) => {
          if (chunk.event === 'status') {
            const label = statusLabel(chunk)
            if (label && !shown && !queued) patchAssistant({ status: label, pending: true })
            return
          }
          if (chunk.event === 'token') {
            const piece = tokenText(chunk)
            if (!piece) return
            queued += piece
            if (!frame) frame = requestAnimationFrame(flushTokens)
            return
          }
          if (chunk.event === 'error') {
            if (frame) cancelAnimationFrame(frame)
            queued = ''
            patchAssistant({
              content: errorText(chunk),
              pending: false,
              error: true,
              status: undefined,
            })
          }
        },
      )
      abortStream = stream.abort
      timer = window.setTimeout(() => {
        abortStream(new Error('The local model is taking too long. Try again in a moment.'))
      }, STREAM_TIMEOUT_MS)
      await stream.done
      if (frame) cancelAnimationFrame(frame)
      flushTokens()
      setMessages((prev) =>
        prev.map((message) => {
          if (message.id !== assistantId) return message
          if (message.error) return { ...message, pending: false, status: undefined }
          return {
            ...message,
            pending: false,
            status: undefined,
            content: shown || message.content || 'I could not generate a reply.',
          }
        }),
      )
    } catch (error) {
      if (shown || queued) {
        if (frame) cancelAnimationFrame(frame)
        flushTokens()
        patchAssistant({ pending: false, status: undefined })
        return
      }
      const rawMessage = error instanceof Error ? error.message : ''
      const detail = rawMessage
        ? parseBackendProblem(rawMessage).detail
        : 'Chat is unavailable right now.'
      patchAssistant({ content: detail, pending: false, error: true, status: undefined })
    } finally {
      window.clearTimeout(timer)
      abortStream()
      setBusy(false)
      void refreshConversations().catch(() => undefined)
    }
  }

  const activeTitle =
    conversations.find((row) => row.id === conversationId)?.title?.trim() ||
    (conversationId ? 'Untitled chat' : 'New chat')

  return (
    <div className="flex h-full min-h-0 bg-background">
      <ChatHistoryRail
        conversations={conversations}
        activeId={conversationId}
        disabled={busy}
        onNew={startNewChat}
        onSelect={(id) => void openConversation(id)}
        className={railClassName}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex h-10 shrink-0 items-center border-b border-border/70 px-4">
          <p className="truncate text-sm font-medium">{activeTitle}</p>
        </div>
        <ChatTranscript
          messages={messages}
          busy={busy}
          account={account}
          onSuggestion={(text) => void send(text)}
        />
        <ChatComposer value={input} busy={busy} onChange={setInput} onSend={() => void send()} />
      </div>
    </div>
  )
}
