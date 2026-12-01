import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { sortState } from '@/features/admin-console/collectionQuery'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

export type AdminColumn<T> = {
  id: string
  header: string
  sortable?: boolean
  sortField?: string
  className?: string
  cell: (row: T) => ReactNode
}

export function AdminDataTable<T extends { id: string }>({
  columns,
  rows,
  sort,
  onSort,
  empty,
  footer,
}: {
  columns: AdminColumn<T>[]
  rows: T[]
  sort?: string
  onSort?: (field: string) => void
  empty: ReactNode
  footer?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead>
            <tr className="border-b bg-muted/30 text-xs text-muted-foreground">
              {columns.map((column) => {
                const field = column.sortField ?? column.id
                const state = column.sortable && sort ? sortState(sort, field) : 'none'
                return (
                  <th key={column.id} className={cn('px-3 py-2 font-medium', column.className)} aria-sort={state}>
                    {column.sortable && onSort ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="-ml-1.5 h-7 gap-1 px-1.5 text-xs font-medium text-muted-foreground"
                        onClick={() => onSort(field)}
                        aria-label={t('admin.sortBy', { column: column.header })}
                      >
                        {column.header}
                        {state === 'ascending' ? (
                          <ArrowUpIcon className="size-3.5" aria-hidden />
                        ) : state === 'descending' ? (
                          <ArrowDownIcon className="size-3.5" aria-hidden />
                        ) : (
                          <ChevronsUpDownIcon className="size-3.5 opacity-50" aria-hidden />
                        )}
                      </Button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-8 text-center text-sm text-muted-foreground">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-border/50 last:border-0">
                  {columns.map((column) => (
                    <td key={column.id} className={cn('px-3 py-2.5 align-middle', column.className)}>
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {footer ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
          {footer}
        </div>
      ) : null}
    </div>
  )
}

export function AdminTablePager({
  count,
  hasMore,
  loading,
  onMore,
}: {
  count: number
  hasMore: boolean
  loading?: boolean
  onMore?: () => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <span>{hasMore ? t('admin.showingMore', { count }) : t('admin.showing', { count })}</span>
      {hasMore && onMore ? (
        <Button type="button" variant="outline" size="sm" disabled={loading} onClick={onMore}>
          {loading ? t('admin.loadingMore') : t('admin.loadMore')}
        </Button>
      ) : null}
    </>
  )
}
