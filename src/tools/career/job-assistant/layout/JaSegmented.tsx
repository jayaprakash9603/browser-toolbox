import {
  Columns3Icon,
  InboxIcon,
  ListIcon,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/shared/utils/cn'

export function JaSegmented<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
}: {
  ariaLabel: string
  value: T
  options: Array<{
    value: T
    label: ReactNode
    badge?: number
    className?: string
    icon?: LucideIcon
  }>
  onChange: (value: T) => void
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-md border border-border bg-muted p-1"
    >
      {options.map((option) => {
        const selected = value === option.value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            id={`ja-trigger-${option.value}`}
            aria-selected={selected}
            className={cn(
              'inline-flex h-7 min-h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              selected
                ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(16,24,40,0.04)]'
                : 'text-muted-foreground hover:text-foreground',
              option.className,
            )}
            onClick={() => onChange(option.value)}
          >
            {Icon ? <Icon className="size-3.5 shrink-0 opacity-80" aria-hidden /> : null}
            {option.label}
            {option.badge != null && option.badge > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 text-[11px] font-medium tabular-nums text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                {option.badge}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

export const JA_SEGMENT_ICONS = {
  board: Columns3Icon,
  list: ListIcon,
  review: InboxIcon,
} as const