import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AdminError, AdminPageHeader, AdminStatusPill } from '@/features/admin-console/AdminUi'
import { formatAdminDate, formatJson } from '@/features/admin-console/format'
import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import type { DescriptorOut, RevisionOut, RuntimeConfigOut, ValidationOut } from '@/features/admin-console/types'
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
import { Switch } from '@/shared/components/ui/switch'
import { Textarea } from '@/shared/components/ui/textarea'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/shared/components/ui/sheet'

function etagFrom(headers: Record<string, string>): string | undefined {
  return headers.etag || headers.ETag
}

export function RuntimePanel() {
  const { t } = useTranslation()
  const { admin, send } = useAdminRequest()
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [mode, setMode] = useState<'structured' | 'json'>('structured')
  const [overriddenOnly, setOverriddenOnly] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, unknown>>({})
  const [jsonDraft, setJsonDraft] = useState('')
  const [reason, setReason] = useState('')
  const [etag, setEtag] = useState<string | undefined>()
  const [diff, setDiff] = useState<ValidationOut | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const config = useQuery({
    queryKey: ['admin', 'runtime-config'],
    queryFn: async () => {
      const result = await send<RuntimeConfigOut>('/runtime-config')
      setEtag(etagFrom(result.headers))
      return result.data
    },
  })
  const revisions = useQuery({
    queryKey: ['admin', 'runtime-revisions'],
    queryFn: () => admin<RevisionOut[]>('/runtime-config/revisions?limit=50'),
  })

  const settings = config.data?.settings ?? []
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return settings.filter((row) => {
      if (overriddenOnly && !row.overridden && !(row.key in drafts)) return false
      if (!term) return true
      return row.key.toLowerCase().includes(term) || row.description.toLowerCase().includes(term)
    })
  }, [drafts, overriddenOnly, q, settings])

  const changes = useMemo(() => {
    if (mode !== 'json') return drafts
    if (!jsonDraft.trim()) return {}
    try {
      return JSON.parse(jsonDraft) as Record<string, unknown>
    } catch {
      return {}
    }
  }, [drafts, jsonDraft, mode])

  const dirtyCount = Object.keys(changes).length

  const validate = useMutation({
    mutationFn: async () => {
      const payload = mode === 'json' ? (JSON.parse(jsonDraft) as Record<string, unknown>) : drafts
      if (Object.keys(payload).length === 0) throw new Error(t('admin.runtime.noDiff'))
      return admin<ValidationOut>('/runtime-config/validate', {
        method: 'POST',
        json: { changes: payload, reason: reason || undefined },
      })
    },
    onSuccess: (data) => setDiff(data),
    onError: (caught) => setError((caught as Error).message),
  })

  const apply = useMutation({
    mutationFn: () => {
      const payload = mode === 'json' ? (JSON.parse(jsonDraft) as Record<string, unknown>) : drafts
      return admin('/runtime-config', {
        method: 'PATCH',
        json: { changes: payload, reason: reason || undefined },
        headers: etag ? { 'If-Match': etag } : undefined,
        stepUp: true,
      })
    },
    onSuccess: () => {
      setDrafts({})
      setJsonDraft('')
      setDiff(null)
      setReason('')
      void queryClient.invalidateQueries({ queryKey: ['admin', 'runtime-config'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'runtime-revisions'] })
    },
    onError: (caught) => setError((caught as Error).message),
  })

  const rollback = useMutation({
    mutationFn: (version: number) =>
      admin('/runtime-config/rollback', {
        method: 'POST',
        json: { version, reason: reason || undefined },
        stepUp: true,
      }),
    onSuccess: () => {
      setHistoryOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'runtime-config'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'runtime-revisions'] })
    },
    onError: (caught) => setError((caught as Error).message),
  })

  if (config.isLoading) return <AppLoadingSkeleton variant="settings" label={t('admin.runtime.title')} />
  if (config.isError) {
    return <AdminError message={(config.error as Error).message} onRetry={() => void config.refetch()} />
  }

  return (
    <div className="pb-20">
      <AdminPageHeader
        title={t('admin.runtime.title')}
        description={t('admin.runtime.description')}
        action={
          <Button type="button" variant="outline" onClick={() => setHistoryOpen(true)}>
            {t('admin.runtime.revisions')}
          </Button>
        }
      />
      <p className="mb-4 text-xs text-muted-foreground">
        {t('admin.runtime.current', { version: config.data?.version ?? '—' })}
      </p>
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === 'structured' ? 'default' : 'outline'}
          onClick={() => setMode('structured')}
        >
          {t('admin.runtime.structured')}
        </Button>
        <Button type="button" size="sm" variant={mode === 'json' ? 'default' : 'outline'} onClick={() => setMode('json')}>
          {t('admin.runtime.json')}
        </Button>
        <label className="ml-auto flex items-center gap-2 text-xs">
          <Switch checked={overriddenOnly} onCheckedChange={setOverriddenOnly} />
          {t('admin.runtime.overriddenOnly')}
        </label>
      </div>
      <Input
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder={t('admin.runtime.search')}
        className="mb-4 max-w-md"
        aria-label={t('admin.search')}
      />
      {mode === 'json' ? (
        <Textarea
          value={jsonDraft}
          onChange={(event) => setJsonDraft(event.target.value)}
          rows={10}
          placeholder={t('admin.runtime.jsonPlaceholder')}
          className="font-mono text-xs"
        />
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((row) => (
            <SettingRow
              key={row.key}
              row={row}
              draft={row.key in drafts ? drafts[row.key] : row.value}
              onChange={(value) => setDrafts((current) => ({ ...current, [row.key]: value }))}
              onReset={() =>
                setDrafts((current) => {
                  const next = { ...current }
                  delete next[row.key]
                  return next
                })
              }
            />
          ))}
          {filtered.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.empty')}</p> : null}
        </div>
      )}

      {dirtyCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">{t('admin.runtime.dirty', { count: dirtyCount })}</span>
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t('admin.reason')}
              className="max-w-xs"
            />
            <Button type="button" variant="outline" onClick={() => { setDrafts({}); setJsonDraft('') }}>
              {t('admin.runtime.discard')}
            </Button>
            <Button type="button" variant="outline" onClick={() => { setError(null); validate.mutate() }}>
              {t('admin.runtime.validate')}
            </Button>
            <Button type="button" disabled={apply.isPending} onClick={() => { setError(null); apply.mutate() }}>
              {apply.isPending ? t('admin.runtime.applying') : t('admin.runtime.apply')}
            </Button>
          </div>
        </div>
      ) : null}

      <Dialog open={Boolean(diff)} onOpenChange={(open) => !open && setDiff(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.runtime.diffTitle')}</DialogTitle>
            <DialogDescription>
              {diff?.valid ? t('admin.runtime.valid') : t('admin.runtime.invalid')}
            </DialogDescription>
          </DialogHeader>
          {diff?.problems.length ? (
            <ul className="list-disc px-4 text-sm text-destructive">
              {diff.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : null}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-1 pr-2">{t('admin.runtime.colKey')}</th>
                  <th className="py-1 pr-2">{t('admin.runtime.colFrom')}</th>
                  <th className="py-1">{t('admin.runtime.colTo')}</th>
                </tr>
              </thead>
              <tbody>
                {(diff?.diff ?? []).map((row) => (
                  <tr key={String(row.key)} className="border-b border-border/40">
                    <td className="py-1 pr-2 font-mono">{String(row.key)}</td>
                    <td className="py-1 pr-2 font-mono">{formatJson(row.from)}</td>
                    <td className="py-1 font-mono">{formatJson(row.to)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDiff(null)}>
              {t('admin.close')}
            </Button>
            <Button type="button" disabled={!diff?.valid || apply.isPending} onClick={() => apply.mutate()}>
              {t('admin.runtime.apply')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="right" className="w-[min(22rem,100%)] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{t('admin.runtime.revisions')}</SheetTitle>
          </SheetHeader>
          <ul className="flex flex-col gap-2 p-4">
            {(revisions.data ?? []).map((rev) => (
              <li key={rev.version} className="rounded-lg border p-3 text-xs">
                <p className="font-semibold">v{rev.version}</p>
                <p className="text-muted-foreground">{formatAdminDate(rev.created_at)}</p>
                <p className="mt-1 font-mono">{rev.changed_keys.join(', ') || '—'}</p>
                {rev.version !== config.data?.version ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    className="mt-2"
                    onClick={() => rollback.mutate(rev.version)}
                  >
                    {t('admin.runtime.rollback', { version: rev.version })}
                  </Button>
                ) : (
                  <p className="mt-2 text-muted-foreground">{t('admin.runtime.current', { version: rev.version })}</p>
                )}
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function SettingRow({
  row,
  draft,
  onChange,
  onReset,
}: {
  row: DescriptorOut
  draft: unknown
  onChange: (value: unknown) => void
  onReset: () => void
}) {
  const { t } = useTranslation()
  const locked = row.read_only || row.reload_mode === 'restart_required'
  const dirty = JSON.stringify(draft) !== JSON.stringify(row.value)
  return (
    <div className="rounded-xl border bg-card p-3 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold">{row.key}</p>
          <p className="mt-1 text-xs text-muted-foreground">{row.description}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {dirty ? <AdminStatusPill tone="warn">{t('admin.runtime.draft')}</AdminStatusPill> : null}
          {row.overridden ? <AdminStatusPill tone="ok">{t('admin.runtime.live')}</AdminStatusPill> : null}
          {row.read_only ? <AdminStatusPill>{t('admin.runtime.readOnly')}</AdminStatusPill> : null}
          {row.reload_mode === 'restart_required' ? (
            <AdminStatusPill tone="warn">{t('admin.runtime.restart')}</AdminStatusPill>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {typeof row.value === 'boolean' ? (
          <Switch checked={Boolean(draft)} disabled={locked} onCheckedChange={onChange} />
        ) : (
          <Input
            value={draft == null ? '' : String(draft)}
            disabled={locked}
            onChange={(event) => {
              const raw = event.target.value
              if (typeof row.value === 'number') onChange(Number(raw))
              else onChange(raw)
            }}
            className="max-w-md font-mono text-xs"
          />
        )}
        {dirty ? (
          <Button type="button" variant="ghost" size="xs" onClick={onReset}>
            {t('admin.runtime.reset')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
