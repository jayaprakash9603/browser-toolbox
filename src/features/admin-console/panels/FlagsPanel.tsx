import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AdminDataTable } from '@/features/admin-console/AdminDataTable'
import { AdminError, AdminPageHeader, AdminStatusPill } from '@/features/admin-console/AdminUi'
import { formatAdminDate } from '@/features/admin-console/format'
import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import type { FlagDefinition, FlagOverride, FlagsOut } from '@/features/admin-console/types'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { Switch } from '@/shared/components/ui/switch'

export function FlagsPanel() {
  const { t } = useTranslation()
  const { admin } = useAdminRequest()
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [draft, setDraft] = useState<{ key: string; scope: 'global' | 'user'; userId: string; enabled: boolean; note: string } | null>(
    null,
  )
  const [error, setError] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['admin', 'flags'],
    queryFn: () => admin<FlagsOut>('/flags'),
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin', 'flags'] })

  const save = useMutation({
    mutationFn: () => {
      if (!draft) throw new Error('No draft')
      return admin(`/flags/${encodeURIComponent(draft.key)}`, {
        method: 'PUT',
        json: {
          enabled: draft.enabled,
          scope: draft.scope,
          user_id: draft.scope === 'user' ? draft.userId || null : null,
          note: draft.note || null,
        },
        stepUp: true,
      })
    },
    onSuccess: () => {
      setDraft(null)
      void invalidate()
    },
    onError: (caught) => setError((caught as Error).message),
  })

  const clear = useMutation({
    mutationFn: (row: FlagOverride) =>
      admin(
        `/flags/${encodeURIComponent(row.key)}?scope=${row.scope}${row.user_id ? `&user_id=${encodeURIComponent(row.user_id)}` : ''}`,
        { method: 'DELETE', stepUp: true },
      ),
    onSuccess: () => void invalidate(),
    onError: (caught) => setError((caught as Error).message),
  })

  const definitions = useMemo(() => {
    const term = q.trim().toLowerCase()
    const rows = query.data?.definitions ?? []
    if (!term) return rows
    return rows.filter(
      (row) =>
        row.key.toLowerCase().includes(term) ||
        row.module.toLowerCase().includes(term) ||
        row.description.toLowerCase().includes(term),
    )
  }, [q, query.data?.definitions])

  if (query.isLoading) return <AppLoadingSkeleton variant="settings" label={t('admin.flags.title')} />
  if (query.isError) {
    return <AdminError message={(query.error as Error).message} onRetry={() => void query.refetch()} />
  }

  const overrides = query.data?.overrides ?? []

  return (
    <div>
      <AdminPageHeader
        title={t('admin.flags.title')}
        description={t('admin.flags.description')}
        action={
          <Button type="button" variant="outline" onClick={() => setDraft({ key: '', scope: 'global', userId: '', enabled: true, note: '' })}>
            {t('admin.flags.addOverride')}
          </Button>
        }
      />
      <Input
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder={t('admin.flags.search')}
        className="mb-4 max-w-md"
        aria-label={t('admin.search')}
      />
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}
      <h2 className="mb-2 text-sm font-semibold">{t('admin.flags.catalog')}</h2>
      <AdminDataTable
        columns={[
          { id: 'key', header: t('admin.flags.colKey'), className: 'font-mono text-xs', cell: (row) => row.key },
          { id: 'module', header: t('admin.flags.colModule'), cell: (row) => row.module },
          { id: 'description', header: t('admin.flags.colDescription'), cell: (row) => row.description },
          {
            id: 'public',
            header: t('admin.flags.colVisibility'),
            cell: (row) => (row.public ? t('admin.flags.public') : t('admin.flags.internal')),
          },
          {
            id: 'default',
            header: t('admin.flags.colDefault'),
            cell: (row) => (row.default ? t('admin.flags.on') : t('admin.flags.off')),
          },
          {
            id: 'actions',
            header: t('admin.flags.colActions'),
            cell: (row: FlagDefinition) => (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setDraft({ key: row.key, scope: 'global', userId: '', enabled: !row.default, note: '' })}
              >
                {t('admin.flags.override')}
              </Button>
            ),
          },
        ]}
        rows={definitions.map((row) => ({ ...row, id: row.key }))}
        empty={t('admin.empty')}
      />

      <h2 className="mt-8 mb-2 text-sm font-semibold">{t('admin.flags.overrides', { count: overrides.length })}</h2>
      <AdminDataTable
        columns={[
          { id: 'key', header: t('admin.flags.colKey'), className: 'font-mono text-xs', cell: (row) => row.key },
          { id: 'scope', header: t('admin.flags.scope'), cell: (row) => row.scope },
          {
            id: 'enabled',
            header: t('admin.flags.colState'),
            cell: (row) => (
              <AdminStatusPill tone={row.enabled ? 'ok' : 'muted'}>
                {row.enabled ? t('admin.flags.on') : t('admin.flags.off')}
              </AdminStatusPill>
            ),
          },
          {
            id: 'updated_at',
            header: t('admin.flags.colUpdated'),
            className: 'font-mono text-xs',
            cell: (row) => formatAdminDate(row.updated_at),
          },
          {
            id: 'actions',
            header: t('admin.flags.colActions'),
            cell: (row) => (
              <Button type="button" variant="outline" size="xs" onClick={() => clear.mutate(row)}>
                {t('admin.flags.clear')}
              </Button>
            ),
          },
        ]}
        rows={overrides.map((row) => ({ ...row, id: `${row.key}:${row.scope}:${row.user_id ?? ''}` }))}
        empty={t('admin.empty')}
      />

      <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('admin.flags.setTitle')}</DialogTitle>
          </DialogHeader>
          {draft ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="flag-key">{t('admin.flags.colKey')}</Label>
                <Input
                  id="flag-key"
                  value={draft.key}
                  onChange={(event) => setDraft({ ...draft, key: event.target.value })}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label>{t('admin.flags.scope')}</Label>
                <Select
                  value={draft.scope}
                  onValueChange={(value) => setDraft({ ...draft, scope: value as 'global' | 'user' })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="global">{t('admin.flags.scopeGlobal')}</SelectItem>
                    <SelectItem value="user">{t('admin.flags.scopeUser')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {draft.scope === 'user' ? (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="flag-user">{t('admin.flags.userId')}</Label>
                  <Input
                    id="flag-user"
                    value={draft.userId}
                    onChange={(event) => setDraft({ ...draft, userId: event.target.value })}
                  />
                </div>
              ) : null}
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={draft.enabled} onCheckedChange={(checked) => setDraft({ ...draft, enabled: checked })} />
                {t('admin.flags.enabled')}
              </label>
              <div className="flex flex-col gap-2">
                <Label htmlFor="flag-note">{t('admin.flags.note')}</Label>
                <Input
                  id="flag-note"
                  value={draft.note}
                  onChange={(event) => setDraft({ ...draft, note: event.target.value })}
                />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDraft(null)}>
              {t('admin.cancel')}
            </Button>
            <Button type="button" disabled={save.isPending || !draft?.key} onClick={() => save.mutate()}>
              {t('admin.flags.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
