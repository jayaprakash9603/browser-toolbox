import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  Loader2Icon,
  RefreshCwIcon,
  SquareIcon,
  XCircleIcon,
} from 'lucide-react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'

import type { LiveDiscoveryProgress } from '../api'
import { ACTIVE_SEARCH_STATUSES, type SearchTask } from './api'

const STAGE_LABELS: Record<string, string> = {
  QUEUED: 'Queued',
  INITIALIZING: 'Preparing strategy & sources',
  DISCOVERING: 'Searching job sources',
  NORMALIZING: 'Normalizing & deduplicating',
  DEDUPLICATING: 'Deduplicating listings',
  FILTERING: 'Filtering against criteria',
  ANALYZING: 'Analyzing requirements',
  MATCHING: 'Matching resume & application history',
  COMPLETED: 'Search completed',
  PARTIALLY_COMPLETED: 'Partially completed (some sources had errors)',
  FAILED: 'Search failed',
  CANCELLED: 'Search cancelled',
}

export function SearchProgressBanner({
  task,
  liveProgress,
  onCancel,
  onRetry,
  cancelling,
  retrying,
}: {
  task: SearchTask | null
  liveProgress: LiveDiscoveryProgress | null
  onCancel: (searchId: string) => void
  onRetry: (searchId: string) => void
  cancelling?: boolean
  retrying?: boolean
}) {
  if (!task && !liveProgress) return null

  const useLive =
    liveProgress && (!task || liveProgress.searchId === task.id)
      ? liveProgress
      : null

  const searchId = task?.id ?? useLive?.searchId ?? ''
  const status = useLive?.status ?? task?.search_status ?? 'QUEUED'
  const stage = useLive?.stage ?? task?.current_stage ?? status
  const pct = Math.max(
    0,
    Math.min(100, useLive?.progressPercentage ?? task?.progress_percentage ?? 0),
  )
  const isActive = ACTIVE_SEARCH_STATUSES.has(status)
  const failedSources = useLive?.failedSources ?? task?.failed_sources ?? 0
  const totalDiscovered = useLive?.totalJobsDiscovered ?? task?.total_jobs_discovered ?? 0
  const matched = useLive?.jobsMatched ?? task?.jobs_matched ?? 0
  const alreadyApplied = useLive?.jobsAlreadyApplied ?? task?.jobs_already_applied ?? 0
  const sourceRuns = task?.source_runs ?? []

  return (
    <div
      className={`space-y-2 rounded-lg border p-3 text-xs ${
        status === 'FAILED'
          ? 'border-rose-500/40 bg-rose-500/5'
          : status === 'PARTIALLY_COMPLETED'
            ? 'border-amber-500/40 bg-amber-500/5'
            : status === 'COMPLETED'
              ? 'border-emerald-500/35 bg-emerald-500/5'
              : 'border-blue-500/35 bg-blue-500/5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isActive ? (
            <Loader2Icon className="size-4 animate-spin text-blue-600 dark:text-blue-400" aria-hidden />
          ) : status === 'COMPLETED' ? (
            <CheckCircle2Icon className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
          ) : status === 'PARTIALLY_COMPLETED' ? (
            <AlertTriangleIcon className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
          ) : (
            <XCircleIcon className="size-4 text-rose-600 dark:text-rose-400" aria-hidden />
          )}
          <div>
            <p className="font-semibold">
              {useLive?.message || STAGE_LABELS[stage] || STAGE_LABELS[status] || status}
            </p>
            <p className="text-xs text-muted-foreground">
              {totalDiscovered} discovered · {matched} matched · {alreadyApplied} already applied
              {failedSources > 0 ? ` · ${failedSources} source error(s)` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs font-semibold tabular-nums">{pct}%</span>
          {isActive && searchId ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 gap-1 px-2 text-xs"
              disabled={cancelling}
              onClick={() => onCancel(searchId)}
            >
              <SquareIcon className="size-2.5" aria-hidden />
              Cancel
            </Button>
          ) : null}
          {!isActive && (failedSources > 0 || status === 'FAILED' || status === 'PARTIALLY_COMPLETED') && searchId ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 gap-1 px-2 text-xs"
              disabled={retrying}
              onClick={() => onRetry(searchId)}
            >
              <RefreshCwIcon className="size-3" aria-hidden />
              Retry Failed
            </Button>
          ) : null}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            status === 'FAILED'
              ? 'bg-rose-500'
              : status === 'PARTIALLY_COMPLETED'
                ? 'bg-amber-500'
                : status === 'COMPLETED'
                  ? 'bg-emerald-500'
                  : 'bg-blue-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Per-Source Status Pills */}
      {sourceRuns.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {sourceRuns.map((run) => {
            const color =
              run.status === 'completed'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : run.status === 'failed'
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : run.status === 'running'
                    ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                    : 'bg-muted text-muted-foreground'
            return (
              <Badge
                key={run.id}
                variant="secondary"
                title={run.error_message || `${run.source_id}: ${run.status}`}
                className={`h-5 gap-1 px-1.5 text-xs font-normal ${color}`}
              >
                <span className="font-medium">{run.source_id}</span>
                <span>
                  {run.status === 'completed'
                    ? `${run.jobs_found}${run.from_cache ? ' (cached)' : ''}`
                    : run.status.replace(/_/g, ' ')}
                </span>
              </Badge>
            )
          })}
        </div>
      ) : null}

      {task?.error_summary ? (
        <p className="text-xs text-rose-600 dark:text-rose-400">{task.error_summary}</p>
      ) : null}
    </div>
  )
}
