import { useQuery } from '@tanstack/react-query'
import { ArrowRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Link } from '@/app/router'
import { AdminError, AdminPageHeader, AdminStatusPill, healthTone } from '@/features/admin-console/AdminUi'
import { formatAdminDate } from '@/features/admin-console/format'
import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import type { AuditOut, Health, Overview, Page } from '@/features/admin-console/types'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'

export function OverviewPanel() {
  const { t } = useTranslation()
  const { admin } = useAdminRequest()
  const overview = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => admin<Overview>('/overview'),
  })
  const health = useQuery({
    queryKey: ['admin', 'health'],
    queryFn: () => admin<Health>('/health'),
    refetchInterval: 30_000,
  })
  const audit = useQuery({
    queryKey: ['admin', 'audit', 'overview'],
    queryFn: () => admin<Page<AuditOut>>('/audit?limit=8&sort=-created_at'),
  })

  if (overview.isLoading) return <AppLoadingSkeleton variant="settings" label={t('admin.overview.title')} />
  if (overview.isError) {
    return <AdminError message={(overview.error as Error).message} onRetry={() => void overview.refetch()} />
  }
  const data = overview.data
  if (!data) return null

  const usersTotal = data.users.total ?? 0
  const modules = Object.entries(health.data?.modules ?? {})

  return (
    <div>
      <AdminPageHeader title={t('admin.overview.title')} description={t('admin.overview.description')} />
      <div className="grid gap-3 sm:grid-cols-2 @[960px]:grid-cols-4">
        <Stat
          label={t('admin.overview.users')}
          value={String(usersTotal)}
          meta={t('admin.overview.usersMeta', {
            active: data.users.active ?? 0,
            admins: data.users.admins ?? 0,
          })}
        />
        <Stat
          label={t('admin.overview.activeModules')}
          value={`${data.modules_active}`}
          meta={t('admin.overview.modulesMeta', {
            active: data.modules_active,
            installed: data.modules_installed,
          })}
        />
        <Stat
          label={t('admin.overview.runtimeConfig')}
          value={`v${data.config_version}`}
          meta={t('admin.overview.server', { version: data.server_version })}
        />
        <Stat
          label={t('admin.overview.outbox')}
          value={String(data.platform.outbox_pending ?? 0)}
          meta={t('admin.overview.outboxMeta', {
            pending: data.platform.outbox_pending ?? 0,
            dead: data.platform.outbox_dead ?? 0,
          })}
        />
      </div>

      <div className="mt-6 grid gap-4 @[960px]:grid-cols-5">
        <section className="rounded-xl border bg-card p-4 shadow-xs @[960px]:col-span-3">
          <h2 className="text-sm font-semibold">{t('admin.overview.healthTitle')}</h2>
          {health.isError ? (
            <p className="mt-3 text-sm text-destructive">{(health.error as Error).message}</p>
          ) : modules.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">{t('admin.empty')}</p>
          ) : (
            <ul className="mt-3 divide-y">
              {modules.slice(0, 8).map(([id, entry]) => (
                <li key={id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="truncate font-medium">{id}</span>
                  <AdminStatusPill tone={healthTone(entry.status)}>{entry.status ?? '—'}</AdminStatusPill>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-xl border bg-card p-4 shadow-xs @[960px]:col-span-2">
          <h2 className="text-sm font-semibold">{t('admin.overview.quickActions')}</h2>
          <div className="mt-3 flex flex-col gap-2">
            <Button asChild variant="outline" className="justify-between">
              <Link to="/admin/users">
                {t('admin.overview.inviteUser')}
                <ArrowRightIcon className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-between">
              <Link to="/admin/runtime">
                {t('admin.overview.openRuntime')}
                <ArrowRightIcon className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-between">
              <Link to="/admin/audit">
                {t('admin.overview.openAudit')}
                <ArrowRightIcon className="size-4" />
              </Link>
            </Button>
          </div>
        </section>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{t('admin.overview.recentAudit')}</h2>
          <Button asChild variant="ghost" size="sm">
            <Link to="/admin/audit">{t('admin.overview.viewAll')}</Link>
          </Button>
        </div>
        <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/30 text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">{t('admin.audit.colWhen')}</th>
                <th className="px-3 py-2 font-medium">{t('admin.audit.colAction')}</th>
                <th className="px-3 py-2 font-medium">{t('admin.audit.colActor')}</th>
                <th className="px-3 py-2 font-medium">{t('admin.audit.colOutcome')}</th>
              </tr>
            </thead>
            <tbody>
              {(audit.data?.data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                    {t('admin.empty')}
                  </td>
                </tr>
              ) : (
                (audit.data?.data ?? []).map((row) => (
                  <tr key={row.id} className="border-b border-border/50 last:border-0">
                    <td className="px-3 py-2 font-mono text-xs">{formatAdminDate(row.created_at)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{row.action}</td>
                    <td className="px-3 py-2 text-xs">{row.actor_id ?? '—'}</td>
                    <td className="px-3 py-2">
                      <AdminStatusPill tone={healthTone(row.outcome)}>{row.outcome}</AdminStatusPill>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function Stat({ label, value, meta }: { label: string; value: string; meta: string }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-xs">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{meta}</p>
    </div>
  )
}
