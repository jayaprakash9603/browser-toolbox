import { ArrowUpIcon, LoaderCircleIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

export function ChatComposer({
  value,
  busy,
  onChange,
  onSend,
}: {
  value: string
  busy: boolean
  onChange: (value: string) => void
  onSend: () => void
}) {
  const areaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [value])

  return (
    <div className="shrink-0 bg-gradient-to-t from-background via-background to-transparent px-3 pb-3 pt-2">
      <div
        className={cn(
          'mx-auto flex max-w-2xl items-end gap-2 rounded-[28px] border border-border/80 bg-card px-3 py-2 shadow-sm',
          'focus-within:border-ring/50 focus-within:ring-2 focus-within:ring-ring/20',
        )}
        aria-busy={busy || undefined}
      >
        <textarea
          ref={areaRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Ask anything"
          rows={1}
          disabled={busy}
          aria-label="Message"
          className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-1 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground disabled:opacity-60"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              onSend()
            }
          }}
        />
        <Button
          type="button"
          size="icon"
          className={cn('mb-0.5 size-9 shrink-0 rounded-full', busy && 'disabled:opacity-100')}
          disabled={busy || !value.trim()}
          onClick={onSend}
          aria-label={busy ? 'Generating reply' : 'Send message'}
        >
          {busy ? <LoaderCircleIcon className="size-4 animate-spin" /> : <ArrowUpIcon className="size-4" />}
        </Button>
      </div>
      <p className="mx-auto mt-2 max-w-2xl px-2 text-center text-[11px] text-muted-foreground">
        Enter to send · Shift+Enter for a new line
      </p>
    </div>
  )
}