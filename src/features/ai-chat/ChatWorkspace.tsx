import { useCallback, useState } from 'react'

import { ChatComposer } from '@/features/ai-chat/ChatComposer'
import { ChatTranscript, type ChatBubble } from '@/features/ai-chat/ChatTranscript'
import { useAuth, useBackend } from '@/features/backend/hooks'

function parseSseTokens(body: string): string[] {
  const tokens: string[] = []
  for (const line of body.split('\n')) {
    if (!line.startsWith('data:')) continue
    const payload = line.slice(5).trim()
    if (!payload || payload === '[DONE]') continue
    try {
      const data = JSON.parse(payload) as { text?: string; token?: string }
      const piece = data.text ?? data.token
      if (piece) tokens.push(piece)
    } catch {
      /* ignore partial frames */
    }
  }
  return tokens
}

function newId(): string {
  return crypto.randomUUID()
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
    setMessages((prev) => [
      ...prev,
      { id: userId, role: 'user', content },
      { id: assistantId, role: 'assistant', content: '', pending: true },
    ])
    try {
      const id = await ensureConversation()
      const stream = await request({
        path: `/api/v1/chat/conversations/${id}/messages`,
        method: 'POST',
        json: { content },
        headers: { Accept: 'text/event-stream' },
      })
      if (!stream || stream.status >= 400) throw new Error('Chat stream failed.')
      const reply = parseSseTokens(stream.body).join('') || 'I could not generate a reply.'
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId ? { ...message, content: reply, pending: false } : message,
        ),
      )
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Chat is unavailable right now.'
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId ? { ...message, content: detail, pending: false } : message,
        ),
      )
    } finally {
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