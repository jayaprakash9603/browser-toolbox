import {
  ArrowLeftRightIcon,
  ClockIcon,
  EyeIcon,
  PlayIcon,
  RefreshCwIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'

import {
  type SearchTask,
  useCompareSearches,
  useDeleteDiscoveryHistory,
  useDiscoveryHistory,
  useRetryDiscoverySearch,
} from './api'

function statusBadgeClass(status: string): string {
  if (status === 'COMPLETED') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  if (status === 'PARTIALLY_COMPLETED') return 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
  if (status === 'FAILED' || status === 'CANCELLED') {
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
  }
  return 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
}

export function SearchHistoryPanel({
  onSelectSearch,
  onRerunProfile,
}: {
  onSelectSearch: (searchId: string) => void
  onRerunProfile: (task: SearchTask) => void
}) {
  const history = useDiscoveryHistory()
  const remove = useDeleteDiscoveryHistory()
  const retry = useRetryDiscoverySearch()

  const [compareA, setCompareA] = useState<string>('')
  const [compareB, setCompareB] = useState<string>('')

  const comparison = useCompareSearches(compareA || null, compareB || null)
  const items = history.data ?? []

  return (
    <div className="space-y-4">
      {/* Compare Two Searches */}
      {items.length >= 2 ? (
        <div className="space-y-2 rounded-lg border border-border/70 bg-card/30 p-3">
          <div className="flex items-center gap-1.5">
            <ArrowLeftRightIcon className="size-3.5 text-primary" aria-hidden />
            <h3 className="text-xs font-semibold">Compare Two Search Runs</h3>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Select value={compareA} onValueChange={setCompareA}>
              <SelectTrigger size="sm" className="h-8 text-xs">
                <SelectValue placeholder="Baseline Search A…" />
              </SelectTrigger>
              <SelectContent>
                {items.map((t) => (
                  <SelectItem key={`a-${t.id}`} value={t.id}>
                    {new Date(t.created_at).toLocaleString()} ({t.total_jobs_discovered} jobs)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={compareB} onValueChange={setCompareB}>
              <SelectTrigger size="sm" className="h-8 text-xs">
                <SelectValue placeholder="Newer Search B…" />
              </SelectTrigger>
              <SelectContent>
                {items.map((t) => (
                  <SelectItem key={`b-${t.id}`} value={t.id}>
                    {new Date(t.created_at).toLocaleString()} ({t.total_jobs_discovered} jobs)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {comparison.data ? (
            <div className="grid gap-2 pt-1 text-xs sm:grid-cols-3">
              <div className="rounded-md bg-emerald-500/10 p-2">
                <span className="text-xs text-muted-foreground">New in Search B</span>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-300">
                  +{comparison.data.new_in_b_count}
                </p>
              </div>
              <div className="rounded-md bg-muted/50 p-2">
                <span className="text-xs text-muted-foreground">In Both</span>
                <p className="text-base font-bold">{comparison.data.common_count}</p>
              </div>
              <div className="rounded-md bg-rose-500/10 p-2">
                <span className="text-xs text-muted-foreground">Only in Search A</span>
                <p className="text-base font-bold text-rose-700 dark:text-rose-300">
                  -{comparison.data.removed_from_a_count}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* History List */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold">Recent Search Runs ({items.length})</h3>
        {items.length === 0 ? (
          <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
            No discovery runs yet. Start a search to see execution history, source diagnostics, and
            comparisons here.
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((task) => {
              const titles = (task.keywords_snapshot?.primary_titles as string[] | undefined) ?? []
              return (
                <li
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/80 p-3 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="secondary"
                        className={`h-4 px-1.5 text-xs ${statusBadgeClass(task.search_status)}`}
                      >
                        {task.search_status}
                      </Badge>
                      <Badge variant="outline" className="h-4 px-1.5 text-xs">
                        {task.trigger_kind}
                      </Badge>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <ClockIcon className="size-3" aria-hidden />
                        {new Date(task.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="truncate font-medium">
                      {titles.length > 0 ? titles.join(', ') : 'Discovery Search'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {task.total_jobs_discovered} discovered · {task.jobs_matched} matched ·{' '}
                      {task.jobs_already_applied} already applied · {task.completed_sources}/
                      {task.total_sources} sources
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1 px-2 text-xs"
                      onClick={() => onSelectSearch(task.id)}
                    >
                      <EyeIcon className="size-3" aria-hidden />
                      Results
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1 px-2 text-xs"
                      onClick={() => onRerunProfile(task)}
                    >
                      <PlayIcon className="size-3" aria-hidden />
                      Re-run
                    </Button>
                    {task.failed_sources > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 px-2 text-xs"
                        disabled={retry.isPending}
                        onClick={() => void retry.mutate(task.id)}
                      >
                        <RefreshCwIcon className="size-3" aria-hidden />
                        Retry
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Delete search history"
                      onClick={() => void remove.mutate(task.id)}
                    >
                      <Trash2Icon className="size-3.5 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
