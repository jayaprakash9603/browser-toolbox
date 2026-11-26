import { CheckCircle2Icon, ClockIcon, ExternalLinkIcon, LockIcon, MailIcon, SearchIcon } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Input } from '@/shared/components/ui/input'

import { type ApplicationRow } from './api'
import { JaEmptyState } from './layout/JaEmptyState'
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
      <div className="p-4">
        <JaEmptyState
          icon={MailIcon}
          title="No applications tracked yet"
          description="Apply on any job portal or company career page to capture it automatically, or quick-add a job below."
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border/60 bg-background/95 px-4 py-2.5 backdrop-blur">
        <div className="relative min-w-[160px] flex-1">
          <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by role, company, portal…"
            className="h-8 pl-8 text-xs"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded-md border bg-background px-2 text-xs text-foreground"
        >
          <option value="all">All stages ({applications.length})</option>
          {Object.values(KANBAN_COLUMN_META).map((col) => (
            <option key={col.id} value={col.id}>
              {col.label}
            </option>
          ))}
        </select>
      </div>

      <ul className="divide-y">
        {filtered.map((row) => {
          const colMeta = KANBAN_COLUMN_META[kanbanColumnForStatus(row.status)]
          const isConfirmed =
            row.status === 'confirmed' ||
            row.email_confirmation_status === 'confirmed' ||
            Boolean(row.confirmation_received_at)
          return (
            <li key={row.id}>
              <button
                type="button"
                className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50"
                onClick={() => onSelect(row.id)}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-foreground">
                      {row.title ?? 'Untitled role'}
                    </span>
                    {row.manual_status_override ? (
                      <LockIcon
                        className="size-3 shrink-0 text-muted-foreground"
                        aria-label="Status manually set"
                      />
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    {row.company_name ? (
                      <span className="font-medium text-foreground/80">{row.company_name}</span>
                    ) : null}
                    {row.portal_name ? <span>· {row.portal_name}</span> : null}
                    {row.job_location ? <span>· {row.job_location}</span> : null}
                    {row.applied_at ? (
                      <span>· {new Date(row.applied_at).toLocaleDateString()}</span>
                    ) : null}
                  </div>
                  {row.latest_email_summary ? (
                    <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                      <MailIcon className="size-3 shrink-0 text-blue-500" />
                      <span className="truncate">{row.latest_email_summary}</span>
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge variant="outline" className={`text-xs ${colMeta.badgeClass}`}>
                    {formatStatusLabel(row.status)}
                  </Badge>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {isConfirmed ? (
                      <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2Icon className="size-3" />
                        Confirmed
                      </span>
                    ) : row.status === 'applied' ? (
                      <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                        <ClockIcon className="size-3" />
                        Pending
                      </span>
                    ) : null}
                    {row.job_url ? (
                      <ExternalLinkIcon className="size-3 text-muted-foreground/60" />
                    ) : null}
                  </div>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
