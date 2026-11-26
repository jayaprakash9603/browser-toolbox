import type { ReactNode } from 'react'

import { cn } from '@/shared/utils/cn'

import { JA_SECTION_DESCRIPTION, JA_SECTION_TITLE } from './tokens'

/**
 * The single header pattern for a Job Assistant tab or section: title, one-line description and
 * the section's actions, wrapping cleanly on narrow side panels.
 */
export function JaSectionHeader({
  title,
  description,
  actions,
  className,
  headingLevel = 2,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  className?: string
  headingLevel?: 2 | 3
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  return (
    <header className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0 space-y-0.5">
        <Heading className={JA_SECTION_TITLE}>{title}</Heading>
        {description ? <p className={JA_SECTION_DESCRIPTION}>{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
