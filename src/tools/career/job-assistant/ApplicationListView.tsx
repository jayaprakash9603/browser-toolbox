import { CheckCircle2Icon, ClockIcon, ExternalLinkIcon, LockIcon, MailIcon, SearchIcon } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Input } from '@/shared/components/ui/input'
import { cn } from '@/shared/utils/cn'

import { type ApplicationRow } from './api'
import { JaEmptyState } from './layout/JaEmptyState'
import { JA_CARD_CLASSES, JA_FIELD_CLASSES, JA_PANEL_PADDING } from './layout/tokens'
import {
  formatStatusLabel,
  KANBAN_COLUMN_META,
  kanbanColumnForStatus,
} from './statusColumns'

export function ApplicationListView({
  applications,
  onSelect,
}: {
  applications: ApplicationRow[]
  onSelect: (id: string) => void
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return applications.filter((row) => {
      if (statusFilter !== 'all' && kanbanColumnForStatus(row.status) !== statusFilter) {
        return false
      }
      if (!q) return true
      return (
        (row.title ?? '').toLowerCase().includes(q) ||
        (row.company_name ?? '').toLowerCase().includes(q) ||
        (row.portal_name ?? '').toLowerCase().includes(q) ||
        (row.job_location ?? '').toLowerCase().includes(q)
      )
    })
  }, [applications, search, statusFilter])

  if (applications.length === 0) {
    return (
      <div className={JA_PANEL_PADDING}>
        <JaEmptyState
          icon={MailIcon}
          title="No applications tracked yet"
          description="Apply on any job portal or company career page to capture it automatically, or add a job from the header."
        />
      </div>
    )
  }

  const filterBar = (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-background/95 px-3 py-2.5 backdrop-blur md:px-6">
      <div className="relative min-w-[160px] flex-1">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by role, company, portal…"
          className={`${JA_FIELD_CLASSES} pl-8`}
        />
      </div>
      <select
        aria-label="Filter by status"
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
        className={`${JA_FIELD_CLASSES} rounded-md border bg-background px-2 text-foreground`}
      >
        <option value="all">All stages ({applications.length})</option>
        {Object.values(KANBAN_COLUMN_META).map((col) => (
          <option key={col.id} value={col.id}>
            {col.label}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <div className="flex flex-col">
      {filterBar}

      <ul className="flex flex-col gap-2 p-3 md:hidden">
        {filtered.map((row) => (
          <li key={row.id}>
            <ListCard row={row} onSelect={onSelect} />
          </li>
        ))}
      </ul>

      <div className={cn('hidden overflow-x-auto px-3 pb-4 md:block md:px-6 md:pt-3')}>
        <div className={JA_CARD_CLASSES}>
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="px-3 py-2.5 font-medium">Role</th>
                <th className="px-3 py-2.5 font-medium">Company</th>
                <th className="px-3 py-2.5 font-medium">Stage</th>
                <th className="px-3 py-2.5 font-medium">Portal</th>
                <th className="px-3 py-2.5 font-medium">Applied</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => {
                const colMeta = KANBAN_COLUMN_META[kanbanColumnForStatus(row.status)]
                const isConfirmed =
                  row.status === 'confirmed' ||
                  row.email_confirmation_status === 'confirmed' ||
                  Boolean(row.confirmation_received_at)
                return (
                  <tr
                    key={row.id}
                    role="button"
                    className="cursor-pointer border-b border-border/70 last:border-0 hover:bg-muted/40 focus-visible:bg-muted/60 focus-visible:outline-none"
                    onClick={() => onSelect(row.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onSelect(row.id)
                      }
                    }}
                    tabIndex={0}
                    aria-label={`Open ${row.title ?? 'Untitled role'}`}
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium text-foreground">
                          {row.title ?? 'Untitled role'}
                        </span>
                        {row.manual_status_override ? (
                          <LockIcon
                            className="size-3 shrink-0 text-muted-foreground"
                            aria-label="Status manually set"
                          />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{row.company_name || '—'}</td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className={`text-xs ${colMeta.badgeClass}`}>
                        {formatStatusLabel(row.status)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{row.portal_name || '—'}</td>
                    <td className="px-3 py-2.5 tabular-nums text-muted-foreground">
                      {row.applied_at ? new Date(row.applied_at).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      {isConfirmed ? (
                        <span className="inline-flex items-center gap-0.5 text-xs text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2Icon className="size-3" aria-hidden />
                          Confirmed
                        </span>
                      ) : row.status === 'applied' ? (
                        <span className="inline-flex items-center gap-0.5 text-xs text-amber-600 dark:text-amber-400">
                          <ClockIcon className="size-3" aria-hidden />
                          Pending
                        </span>
                      ) : row.job_url ? (
                        <ExternalLinkIcon className="size-3 text-muted-foreground/60" aria-hidden />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function ListCard({ row, onSelect }: { row: ApplicationRow; onSelect: (id: string) => void }) {
  const colMeta = KANBAN_COLUMN_META[kanbanColumnForStatus(row.status)]
  const isConfirmed =
    row.status === 'confirmed' ||
    row.email_confirmation_status === 'confirmed' ||
    Boolean(row.confirmation_received_at)

  return (
    <button
      type="button"
      className={`${JA_CARD_CLASSES} flex w-full items-start justify-between gap-3 p-3 text-left transition-colors hover:border-primary/40`}
      onClick={() => onSelect(row.id)}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium text-foreground">
            {row.title ?? 'Untitled role'}
          </span>
          {row.manual_status_override ? (
            <LockIcon className="size-3 shrink-0 text-muted-foreground" aria-label="Status manually set" />
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {row.company_name ? (
            <span className="font-medium text-foreground/80">{row.company_name}</span>
          ) : null}
          {row.portal_name ? <span>· {row.portal_name}</span> : null}
          {row.job_location ? <span>· {row.job_location}</span> : null}
          {row.applied_at ? <span>· {new Date(row.applied_at).toLocaleDateString()}</span> : null}
        </div>
        {row.latest_email_summary ? (
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <MailIcon className="size-3 shrink-0 text-blue-500" aria-hidden />
            <span className="truncate">{row.latest_email_summary}</span>
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Badge variant="outline" className={`text-xs ${colMeta.badgeClass}`}>
          {formatStatusLabel(row.status)}
        </Badge>
        {isConfirmed ? (
          <span className="inline-flex items-center gap-0.5 text-xs text-emerald-600 dark:text-emerald-400">
            <CheckCircle2Icon className="size-3" aria-hidden />
            Confirmed
          </span>
        ) : row.status === 'applied' ? (
          <span className="inline-flex items-center gap-0.5 text-xs text-amber-600 dark:text-amber-400">
            <ClockIcon className="size-3" aria-hidden />
            Pending
          </span>
        ) : null}
      </div>
    </button>
  )
}
