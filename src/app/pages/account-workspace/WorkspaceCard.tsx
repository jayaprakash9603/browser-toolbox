import type { ReactNode } from 'react'

import { cn } from '@/shared/utils/cn'

export function WorkspacePageHeader({
  title,
  description,
}: {
  title: string
  description?: string
}) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
      {description ? (
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
      ) : null}
    </header>
  )
}

export function WorkspaceCard({
  children,
  className,
  tone = 'default',
}: {
  children: ReactNode
  className?: string
  tone?: 'default' | 'danger'
}) {
  return (
    <section
      className={cn(
        'overflow-hidden rounded-lg border bg-card shadow-sm',
        tone === 'danger' ? 'border-destructive/30' : 'border-border',
        className,
      )}
    >
      {children}
    </section>
  )
}

export function WorkspaceCardHeader({
  title,
  description,
  action,
  tone = 'default',
}: {
  title: string
  description?: string
  action?: ReactNode
  tone?: 'default' | 'danger'
}) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h2
          className={cn(
            'text-base font-semibold tracking-tight',
            tone === 'danger' ? 'text-destructive' : 'text-foreground',
          )}
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function WorkspaceCardRow({
  title,
  description,
  action,
  tone = 'default',
}: {
  title: string
  description?: string
  action?: ReactNode
  tone?: 'default' | 'danger'
}) {
  return (
    <div className="flex flex-col gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p
          className={cn(
            'text-sm font-semibold',
            tone === 'danger' ? 'text-destructive' : 'text-foreground',
          )}
        >
          {title}
        </p>
        {description ? (
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
