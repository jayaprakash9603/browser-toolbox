import { useInfiniteQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AdminDataTable, AdminTablePager } from '@/features/admin-console/AdminDataTable'
import { AdminError, AdminPageHeader, AdminStatusPill, healthTone } from '@/features/admin-console/AdminUi'
import { buildCollectionQuery, toggleSort } from '@/features/admin-console/collectionQuery'
import { formatAdminDate, formatJson } from '@/features/admin-console/format'
import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import type { AuditOut, Page } from '@/features/admin-console/types'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { Input } from '@/shared/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/components/ui/sheet'

export function AuditPanel() {
  const { t } = useTranslation()
  const { admin } = useAdminRequest()
  const [q, setQ] = useState('')
  const [outcome, setOutcome] = useState('all')
  const [actorType, setActorType] = useState('all')
  const [sort, setSort] = useState('-created_at')
  const [selected, setSelected] = useState<AuditOut | null>(null)
  const [actorFilter, setActorFilter] = useState('')

  const queryKey = useMemo(
    () => ['admin', 'audit', { q, outcome, actorType, sort, actorFilter }] as const,
    [actorFilter, actorType, outcome, q, sort],
  )

  const list = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      admin<Page<AuditOut>>(
        `/audit?${buildCollectionQuery({
          limit: 25,
          cursor: pageParam,
          sort,
          filters: {
            'filter[action][prefix]': q.trim() || undefined,
            'filter[outcome][eq]': outcome === 'all' ? undefined : outcome,
            'filter[actor_type][eq]': actorType === 'all' ? undefined : actorType,
            'filter[actor_id][eq]': actorFilter || undefined,
          },
        })}`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.has_more ? last.page.next_cursor ?? undefined : undefined),
  })

  const rows = list.data?.pages.flatMap((page) => page.data) ?? []
  const lastPage = list.data?.pages.at(-1)

  if (list.isLoading) return <AppLoadingSkeleton variant="settings" label={t('admin.audit.title')} />
  if (list.isError) {
    return <AdminError message={(list.error as Error).message} onRetry={() => void list.refetch()} />
  }

  return (
    <div>
      <AdminPageHeader title={t('admin.audit.title')} description={t('admin.audit.description')} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={t('admin.audit.search')}
          className="max-w-xs"
          aria-label={t('admin.search')}
        />
        <Select value={outcome} onValueChange={setOutcome}>
          <SelectTrigger className="w-36" aria-label={t('admin.audit.filterOutcome')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('admin.filterAll')}</SelectItem>
            <SelectItem value="success">{t('admin.status.success')}</SelectItem>
            <SelectItem value="denied">{t('admin.status.denied')}</SelectItem>
            <SelectItem value="failure">{t('admin.status.failure')}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={actorType} onValueChange={setActorType}>
          <SelectTrigger className="w-36" aria-label={t('admin.audit.filterActorType')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('admin.filterAll')}</SelectItem>
            <SelectItem value="admin">admin</SelectItem>
            <SelectItem value="user">user</SelectItem>
            <SelectItem value="system">system</SelectItem>
          </SelectContent>
        </Select>
        {actorFilter ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setActorFilter('')}>
            {actorFilter}
          </Button>
        ) : null}
      </div>
      <AdminDataTable
        columns={[
          {
            id: 'created_at',
            header: t('admin.audit.colWhen'),
            sortable: true,
            className: 'font-mono text-xs',
            cell: (row) => formatAdminDate(row.created_at),
          },
          {
            id: 'action',
            header: t('admin.audit.colAction'),
            sortable: true,
            className: 'font-mono text-xs',
            cell: (row) => row.action,
          },
          {
            id: 'actor_id',
            header: t('admin.audit.colActor'),
            className: 'font-mono text-xs',
            cell: (row) => row.actor_id ?? '—',
          },
          {
            id: 'target',
            header: t('admin.audit.colTarget'),
            className: 'font-mono text-xs',
            cell: (row) => [row.target_type, row.target_id].filter(Boolean).join(':') || '—',
          },
          {
            id: 'outcome',
            header: t('admin.audit.colOutcome'),
            cell: (row) => <AdminStatusPill tone={healthTone(row.outcome)}>{row.outcome}</AdminStatusPill>,
          },
          {
            id: 'inspect',
            header: t('admin.audit.inspect'),
            cell: (row) => (
              <Button type="button" variant="outline" size="xs" onClick={() => setSelected(row)}>
                {t('admin.audit.inspect')}
              </Button>
            ),
          },
        ]}
        rows={rows}
        sort={sort}
        onSort={(field) => setSort((current) => toggleSort(current, field))}
        empty={t('admin.empty')}
        footer={
          <AdminTablePager
            count={rows.length}
            hasMore={Boolean(lastPage?.page.has_more)}
            loading={list.isFetchingNextPage}
            onMore={() => void list.fetchNextPage()}
          />
        }
      />
      <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent side="right" className="w-[min(24rem,100%)] overflow-y-auto">
          {selected ? (
            <>
              <SheetHeader>
                <SheetTitle>{t('admin.audit.inspector')}</SheetTitle>
                <SheetDescription className="font-mono text-[11px]">{selected.id}</SheetDescription>
              </SheetHeader>
              <dl className="space-y-3 px-4 py-4 text-sm">
                <Item label={t('admin.audit.colAction')} value={selected.action} mono />
                <Item label={t('admin.audit.colWhen')} value={formatAdminDate(selected.created_at)} mono />
                <Item label={t('admin.audit.colActor')} value={`${selected.actor_type} ${selected.actor_id ?? ''}`.trim()} />
                <Item
                  label={t('admin.audit.colTarget')}
                  value={[selected.target_type, selected.target_id].filter(Boolean).join(':') || '—'}
                />
                <Item label={t('admin.audit.colOutcome')} value={selected.outcome} />
                <Item label={t('admin.audit.requestId')} value={selected.request_id ?? '—'} mono />
                <Item label={t('admin.audit.changedKeys')} value={selected.changed_keys.join(', ') || '—'} mono />
                <div>
                  <dt className="text-xs text-muted-foreground">{t('admin.audit.metadata')}</dt>
                  <dd className="mt-1 overflow-x-auto rounded-md bg-muted/40 p-2 font-mono text-[11px]">
                    {formatJson(selected.metadata)}
                  </dd>
                </div>
                {selected.actor_id ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setActorFilter(selected.actor_id ?? '')
                      setSelected(null)
                    }}
                  >
                    {t('admin.audit.filterActor')}
                  </Button>
                ) : null}
              </dl>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={mono ? 'mt-0.5 font-mono text-xs' : 'mt-0.5'}>{value}</dd>
    </div>
  )
}
