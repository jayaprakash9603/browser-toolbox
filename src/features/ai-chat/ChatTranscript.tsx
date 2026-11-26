import { SparklesIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { ChatMarkdown } from '@/features/ai-chat/ChatMarkdown'
import { profileInitials } from '@/features/backend/profileInitials'
import type { BackendAccountSnapshot } from '@/core/backend'
import { cn } from '@/shared/utils/cn'

export type ChatBubble = {
  id: string
  role: 'user' | 'assistant'
  content: string
  pending?: boolean
  status?: string
  error?: boolean
}

const SUGGESTIONS = [
  'How do I open and use Color Picker?',
  'Summarize my Job Assistant applications and status',
  'How does the Job Assistant Kanban pipeline work?',
  'Help me tailor a resume and prepare for an interview',
]

export function ChatTranscript({
  messages,
  busy,
  account,
  onSuggestion,
}: {
  messages: ChatBubble[]
  busy: boolean
  account: BackendAccountSnapshot | null
  onSuggestion: (text: string) => void
}) {
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, busy])

  if (messages.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-8">
        <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <SparklesIcon className="size-6" aria-hidden />
        </span>
        <h2 className="text-center text-xl font-semibold tracking-tight">How can I help today?</h2>
        <p className="mt-2 max-w-sm text-center text-sm leading-relaxed text-muted-foreground">
          Ask how to find or use any One Panel tool, check your live Job Assistant stats, or get
          resume and interview help. Replies stay on your local backend.
        </p>
        <div className="mt-6 flex w-full max-w-md flex-col gap-2">
          {SUGGESTIONS.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => onSuggestion(text)}
              className="rounded-2xl border border-border/80 bg-card px-4 py-3 text-left text-sm leading-snug shadow-xs transition-colors hover:bg-muted/60"
            >
              {text}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-5">
        {messages.map((message) =>
          message.role === 'user' ? (
            <div key={message.id} className="flex justify-end gap-2">
              <div className="max-w-[85%] rounded-3xl rounded-br-lg bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground whitespace-pre-wrap">
                {message.content}
              </div>
              <span
                className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold"
                aria-hidden
              >
                {account ? profileInitials(account) : 'YO'}
              </span>
            </div>
          ) : (
            <div key={message.id} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <SparklesIcon className="size-3.5" aria-hidden />
              </span>
              <div
                className={cn('min-w-0 flex-1 pt-0.5', message.error && 'text-destructive')}
                aria-busy={message.pending || undefined}
                aria-live="polite"
              >
                {message.pending && !message.content ? (
                  <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                    <TypingDots />
                    <span className="text-xs">{message.status ?? 'Thinking…'}</span>
                  </span>
                ) : message.error ? (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
                ) : (
                  <ChatMarkdown content={message.content} />
                )}
                {message.pending && message.content ? (
                  <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-foreground/70" />
                ) : null}
              </div>
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>
    </div>
  )
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-label="Assistant is typing">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cn('size-1.5 rounded-full bg-muted-foreground/70', 'animate-bounce')}
          style={{ animationDelay: `${i * 120}ms` }}
        />
      ))}
    </span>
  )
}