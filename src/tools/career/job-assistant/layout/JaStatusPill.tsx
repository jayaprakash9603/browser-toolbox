import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/shared/utils/cn'

import { JA_TONE_CLASSES, type JaTone } from './tokens'

/**
 * Compact status indicator for the toolbar (live activity, sync, auto-tracking). Always pairs a
 * label with the tone so colour is never the only signal. `live` shows a pulsing dot.
 */
export function JaStatusPill({
  tone = 'neutral',
  icon: Icon,
  live = false,
  children,
  className,
}: {
  tone?: JaTone
  icon?: LucideIcon
  live?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex min-w-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        JA_TONE_CLASSES[tone],
        className,
      )}
    >
      {live ? (
        <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-current motion-reduce:animate-none" aria-hidden />
      ) : null}
      {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden /> : null}
      <span className="truncate">{children}</span>
    </span>
  )
}
