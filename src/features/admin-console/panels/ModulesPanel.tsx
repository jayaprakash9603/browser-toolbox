import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AdminError, AdminPageHeader, AdminStatusPill, healthTone } from '@/features/admin-console/AdminUi'
import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import type { ModuleOut } from '@/features/admin-console/types'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Switch } from '@/shared/components/ui/switch'
import { Textarea } from '@/shared/components/ui/textarea'

export function ModulesPanel() {
  const { t } = useTranslation()
  const { admin } = useAdminRequest()
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [pending, setPending] = useState<ModuleOut | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['admin', 'modules'],
    queryFn: () => admin<ModuleOut[]>('/modules'),
  })

  const toggle = useMutation({
    mutationFn: ({ module, enabled, note }: { module: ModuleOut; enabled: boolean; note?: string }) =>
      admin(`/modules/${module.id}`, {
        method: 'PATCH',
        json: { enabled, reason: note || undefined },
        stepUp: true,
      }),
    onSuccess: () => {
      setPending(null)
      setReason('')
      void queryClient.invalidateQueries({ queryKey: ['admin', 'modules'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] })
    },
    onError: (caught) => setError((caught as Error).message),
  })

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    const rows = query.data ?? []
    if (!term) return rows
    return rows.filter(
      (row) =>
        row.name.toLowerCase().includes(term) ||
        row.key.toLowerCase().includes(term) ||
        row.id.toLowerCase().includes(term) ||
        row.api_prefixes.some((prefix) => prefix.toLowerCase().includes(term)),
    )
  }, [q, query.data])

  if (query.isLoading) return <AppLoadingSkeleton variant="settings" label={t('admin.modules.title')} />
  if (query.isError) {
    return <AdminError message={(query.error as Error).message} onRetry={() => void query.refetch()} />
  }

  return (
    <div>
      <AdminPageHeader title={t('admin.modules.title')} description={t('admin.modules.description')} />
      <Input
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder={t('admin.modules.search')}
        className="mb-4 max-w-md"
        aria-label={t('admin.search')}
      />
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}
      <div className="flex flex-col gap-3">
        {filtered.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.empty')}</p> : null}
        {filtered.map((row) => (
          <article key={row.id} className="rounded-xl border bg-card p-4 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold">{row.name}</h2>
                  {row.core ? <AdminStatusPill tone="muted">{t('admin.modules.core')}</AdminStatusPill> : null}
                  <AdminStatusPill tone={healthTone(row.health)}>{row.health}</AdminStatusPill>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {row.key} · v{row.version}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">{row.description}</p>
              </div>
              {row.core ? (
                <AdminStatusPill tone="ok">{t('admin.modules.lockedOn')}</AdminStatusPill>
              ) : (
                <Switch
                  checked={row.active}
                  aria-label={row.name}
                  onCheckedChange={(checked) => {
                    setError(null)
                    if (checked) {
                      toggle.mutate({ module: row, enabled: true })
                    } else {
                      setPending(row)
                    }
                  }}
                />
              )}
            </div>
            {row.api_prefixes.length > 0 ? (
              <p className="mt-3 font-mono text-[11px] text-muted-foreground">
                {t('admin.modules.api')}: {row.api_prefixes.join(', ')}
              </p>
            ) : null}
            {row.features.length > 0 ? (
              <ul className="mt-3 divide-y rounded-lg border">
                {row.features.map((feature) => (
                  <li key={feature.key} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <span>
                      <span className="font-medium">{feature.name}</span>
                      <span className="ml-2 text-muted-foreground">{feature.description}</span>
                    </span>
                    <span className="text-muted-foreground">
                      {feature.effective ?? feature.default ? t('admin.flags.on') : t('admin.flags.off')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </article>
        ))}
      </div>
      <Dialog open={Boolean(pending)} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('admin.modules.disableTitle', { name: pending?.id ?? '' })}</DialogTitle>
            <DialogDescription>{t('admin.modules.disableBody')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="module-disable-reason">{t('admin.modules.reason')}</Label>
            <Textarea
              id="module-disable-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPending(null)}>
              {t('admin.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={toggle.isPending || !pending}
              onClick={() => pending && toggle.mutate({ module: pending, enabled: false, note: reason })}
            >
              {t('admin.modules.confirmDisable')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
