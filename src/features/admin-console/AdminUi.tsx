import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

export function AdminPageHeader({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  )
}

export function AdminError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm">
      <p className="font-medium text-destructive">{t('admin.error')}</p>
      <p className="mt-1 text-foreground">{message}</p>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          {t('admin.retry')}
        </Button>
      ) : null}
    </div>
  )
}

export function AdminStatusPill({
  tone = 'muted',
  children,
}: {
  tone?: 'ok' | 'warn' | 'bad' | 'muted'
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold',
        tone === 'ok' && 'bg-[color-mix(in_oklab,var(--success)_14%,transparent)] text-[var(--success)]',
        tone === 'warn' && 'bg-[color-mix(in_oklab,var(--warning)_16%,transparent)] text-[var(--warning)]',
        tone === 'bad' && 'bg-destructive/10 text-destructive',
        tone === 'muted' && 'bg-muted text-muted-foreground',
      )}
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          tone === 'ok' && 'bg-[var(--success)]',
          tone === 'warn' && 'bg-[var(--warning)]',
          tone === 'bad' && 'bg-destructive',
          tone === 'muted' && 'bg-muted-foreground',
        )}
        aria-hidden
      />
      {children}
    </span>
  )
}

export function healthTone(status: string | undefined): 'ok' | 'warn' | 'bad' | 'muted' {
  if (status === 'ok' || status === 'active' || status === 'success' || status === 'enabled') return 'ok'
  if (status === 'degraded' || status === 'warning' || status === 'suspended') return 'warn'
  if (status === 'down' || status === 'error' || status === 'denied' || status === 'failure' || status === 'disabled') {
    return 'bad'
  }
  return 'muted'
}
