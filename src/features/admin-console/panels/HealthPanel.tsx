import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AdminError, AdminPageHeader, AdminStatusPill, healthTone } from '@/features/admin-console/AdminUi'
import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import type { Health } from '@/features/admin-console/types'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'

export function HealthPanel() {
  const { t } = useTranslation()
  const { admin } = useAdminRequest()
  const query = useQuery({
    queryKey: ['admin', 'health'],
    queryFn: () => admin<Health>('/health'),
    refetchInterval: 30_000,
  })

  if (query.isLoading) return <AppLoadingSkeleton variant="settings" label={t('admin.health.title')} />
  if (query.isError) {
    return <AdminError message={(query.error as Error).message} onRetry={() => void query.refetch()} />
  }
  const data = query.data
  if (!data) return null

  const modules = Object.entries(data.modules ?? {})
  const allOk = data.status === 'ok'

  return (
    <div>
      <AdminPageHeader
        title={t('admin.health.title')}
        description={t('admin.health.description')}
        action={
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            {t('admin.health.refresh')}
          </Button>
        }
      />
      <div className="mb-4 rounded-xl border bg-card p-4 shadow-xs">
        <p className="text-sm font-semibold">{allOk ? t('admin.health.allOk') : t('admin.health.issues')}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 @[960px]:grid-cols-4">
          <Metric label={t('admin.health.overall')} value={<AdminStatusPill tone={healthTone(data.status)}>{data.status}</AdminStatusPill>} />
          <Metric label={t('admin.health.database')} value={<AdminStatusPill tone={healthTone(data.database)}>{data.database}</AdminStatusPill>} />
          <Metric label={t('admin.health.outboxPending')} value={String(data.platform.outbox_pending ?? 0)} />
          <Metric label={t('admin.health.outboxDead')} value={String(data.platform.outbox_dead ?? 0)} />
        </div>
      </div>
      <h2 className="mb-3 text-sm font-semibold">{t('admin.health.modules')}</h2>
      <div className="grid gap-3 @[640px]:grid-cols-2">
        {modules.map(([id, entry]) => (
          <article key={id} className="rounded-xl border bg-card p-4 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold">{id}</h3>
              <AdminStatusPill tone={healthTone(entry.status)}>{entry.status ?? '—'}</AdminStatusPill>
            </div>
            {entry.detail ? <p className="mt-2 text-xs text-muted-foreground">{entry.detail}</p> : null}
          </article>
        ))}
      </div>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-1 text-sm font-semibold tabular-nums">{value}</div>
    </div>
  )
}
