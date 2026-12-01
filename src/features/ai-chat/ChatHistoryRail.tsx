import { MessageSquareIcon, PlusIcon } from 'lucide-react'

import { Button } from '@/shared/components/ui/button'
import { ScrollArea } from '@/shared/components/ui/scroll-area'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip'
import { cn } from '@/shared/utils/cn'

export type ChatConversation = {
  id: string
  title: string | null
  created_at: string
  updated_at: string
}

export function ChatHistoryRail({
  conversations,
  activeId,
  disabled,
  onNew,
  onSelect,
  className,
}: {
  conversations: ChatConversation[]
  activeId: string | null
  disabled: boolean
  onNew: () => void
  onSelect: (id: string) => void
  className?: string
}) {
  return (
    <nav
      className={cn(
        'flex w-44 shrink-0 flex-col border-r border-border/70 bg-muted/20',
        className,
      )}
      aria-label="Chat history"
    >
      <div className="flex items-center justify-between gap-1 px-2 py-2">
        <p className="px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          History
        </p>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              disabled={disabled}
              onClick={onNew}
              aria-label="New chat"
            >
              <PlusIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>New chat</TooltipContent>
        </Tooltip>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {conversations.length === 0 ? (
          <p className="px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            Saved chats appear here after you send a message.
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5 px-1.5 pb-2">
            {conversations.map((conversation) => {
              const selected = conversation.id === activeId
              return (
                <li key={conversation.id}>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-current={selected ? 'page' : undefined}
                    onClick={() => onSelect(conversation.id)}
                    className={cn(
                      'flex w-full items-start gap-1.5 rounded-md px-2 py-1.5 text-left text-xs leading-snug',
                      selected
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground hover:bg-background/70 hover:text-foreground',
                      disabled && 'opacity-60',
                    )}
                  >
                    <MessageSquareIcon className="mt-0.5 size-3 shrink-0 opacity-70" aria-hidden />
                    <span className="line-clamp-2">
                      {conversation.title?.trim() || 'Untitled chat'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </ScrollArea>
    </nav>
  )
}
