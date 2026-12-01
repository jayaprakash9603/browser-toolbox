import {
  AlertTriangleIcon,
  CheckIcon,
  GitMergeIcon,
  InboxIcon,
  Loader2Icon,
  MailWarningIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'

import {
  type ApplicationRow,
  type EmailUpdateRow,
  type ReviewCandidateRow,
  useEmailReviewQueue,
  useRematchEmails,
  useResolveEmailReview,
  useResolveReviewItem,
  useReviewQueue,
} from './api'
import { JaEmptyState } from './layout/JaEmptyState'
import { JaSectionHeader } from './layout/JaSectionHeader'
import { JA_CARD_CLASSES, JA_PANEL_PADDING } from './layout/tokens'
import { KANBAN_COLUMN_META, KANBAN_COLUMNS } from './statusColumns'

export function ReviewQueuePanel({ applications }: { applications: ApplicationRow[] }) {
  const browserQueue = useReviewQueue()
  const emailQueue = useEmailReviewQueue()
  const resolveBrowser = useResolveReviewItem()
  const resolveEmail = useResolveEmailReview()
  const rematch = useRematchEmails()

  const browserItems = browserQueue.data ?? []
  const emailItems = emailQueue.data ?? []
  const totalCount = browserItems.length + emailItems.length

  return (
    <div className={`mx-auto w-full max-w-[1040px] space-y-5 ${JA_PANEL_PADDING}`}>
      <JaSectionHeader
        title="Review queue"
        description="Low-confidence detections, suspected duplicates, unmatched job emails and manual-status conflicts wait here before they change your pipeline."
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={rematch.isPending}
            onClick={() => void rematch.mutateAsync()}
          >
            {rematch.isPending ? (
              <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <RefreshCwIcon className="size-3.5" aria-hidden />
            )}
            Re-run email matcher
          </Button>
        }
      />

      {totalCount === 0 && !browserQueue.isLoading && !emailQueue.isLoading ? (
        <JaEmptyState
          icon={InboxIcon}
          title="All caught up"
          description="No pending detections, ambiguous email matches or status conflicts need your review."
        />
      ) : null}

      {/* Browser Detections & Suspected Duplicates */}
      {browserItems.length > 0 ? (
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <AlertTriangleIcon className="size-3.5 text-amber-500" />
            Browser Detections & Suspected Duplicates ({browserItems.length})
          </h3>
          <div className="space-y-2.5">
            {browserItems.map((item) => (
              <BrowserReviewCard
                key={item.id}
                item={item}
                applications={applications}
                busy={resolveBrowser.isPending}
                onResolve={(payload) => void resolveBrowser.mutateAsync(payload)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Email Unmatched & Conflicts */}
      {emailItems.length > 0 ? (
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <MailWarningIcon className="size-3.5 text-blue-500" />
            Email Matches & Status Conflicts ({emailItems.length})
          </h3>
          <div className="space-y-2.5">
            {emailItems.map((msg) => (
              <EmailReviewCard
                key={msg.id}
                message={msg}
                applications={applications}
                busy={resolveEmail.isPending}
                onResolve={(payload) => void resolveEmail.mutateAsync(payload)}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function BrowserReviewCard({
  item,
  applications,
  busy,
  onResolve,
}: {
  item: ReviewCandidateRow
  applications: ApplicationRow[]
  busy: boolean
  onResolve: (input: {
    candidateId: string
    action: 'confirm' | 'merge' | 'dismiss'
    company_name?: string
    job_title?: string
    status?: string
    merge_application_id?: string
  }) => void
}) {
  const proposed = item.proposed ?? {}
  const [company, setCompany] = useState(proposed.company_name ?? '')
  const [title, setTitle] = useState(proposed.job_title ?? '')
  const [status, setStatus] = useState(
    proposed.state === 'CONFIRMED' ? 'confirmed' : 'applied',
  )
  const [mergeAppId, setMergeAppId] = useState(
    proposed.suspected_duplicate_id ?? item.application_id ?? '',
  )
  const confPct =
    item.confidence != null
      ? Math.round(item.confidence <= 1 ? item.confidence * 100 : item.confidence)
      : null

  return (
    <div className={`${JA_CARD_CLASSES} space-y-2.5 p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300">
            {proposed.suspected_duplicate_id ? 'Suspected duplicate' : 'Weak signal'}
          </Badge>
          {proposed.portal_name ? (
            <Badge variant="secondary" className="text-xs">
              {proposed.portal_name}
            </Badge>
          ) : null}
          {confPct !== null ? (
            <span className="text-xs tabular-nums text-muted-foreground">
              {confPct}% confidence
            </span>
          ) : null}
        </div>
        <span className="text-xs text-muted-foreground">
          {new Date(item.created_at).toLocaleString()}
        </span>
      </div>

      {proposed.reason ? (
        <p className="text-xs text-muted-foreground">{proposed.reason}</p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-3">
        <Input
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="Company name"
          className="h-8 text-xs"
        />
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Job title"
          className="h-8 text-xs"
        />
        <select
          aria-label="Target status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-8 rounded-md border bg-background px-2 text-xs"
        >
          {KANBAN_COLUMNS.map((col) => (
            <option key={col} value={col}>
              {KANBAN_COLUMN_META[col].label}
            </option>
          ))}
        </select>
      </div>

      {applications.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Merge with existing application"
            value={mergeAppId}
            onChange={(e) => setMergeAppId(e.target.value)}
            className="h-8 min-w-[200px] flex-1 rounded-md border bg-background px-2 text-xs"
          >
            <option value="">Create as new application (or pick one to merge)</option>
            {applications.map((app) => (
              <option key={app.id} value={app.id}>
                {(app.company_name || 'Unknown') + ' — ' + (app.title || 'Untitled')}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <Button
          type="button"
          size="sm"
          className="h-8 px-2.5 text-xs"
          disabled={busy}
          onClick={() =>
            onResolve({
              candidateId: item.id,
              action: 'confirm',
              company_name: company || undefined,
              job_title: title || undefined,
              status,
            })
          }
        >
          <CheckIcon className="mr-1 size-3" />
          Confirm & Save
        </Button>
        {mergeAppId ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            disabled={busy}
            onClick={() =>
              onResolve({
                candidateId: item.id,
                action: 'merge',
                merge_application_id: mergeAppId,
                status,
              })
            }
          >
            <GitMergeIcon className="mr-1 size-3" />
            Merge into selected
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 px-2 text-xs text-muted-foreground"
          disabled={busy}
          onClick={() => onResolve({ candidateId: item.id, action: 'dismiss' })}
        >
          <XIcon className="mr-1 size-3" />
          Dismiss
        </Button>
      </div>
    </div>
  )
}

function EmailReviewCard({
  message,
  applications,
  busy,
  onResolve,
}: {
  message: EmailUpdateRow
  applications: ApplicationRow[]
  busy: boolean
  onResolve: (input: {
    messageId: string
    action: 'link_and_apply' | 'keep_manual' | 'dismiss'
    application_id?: string
    override_status?: string
  }) => void
}) {
  const isConflict = message.match_state === 'conflict'
  const [selectedAppId, setSelectedAppId] = useState(message.matched_application_id ?? '')
  const [targetStatus, setTargetStatus] = useState(message.suggested_status ?? 'confirmed')

  return (
    <div className={`${JA_CARD_CLASSES} space-y-2.5 p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {isConflict ? (
            <Badge variant="outline" className="gap-1 border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300">
              <ShieldAlertIcon className="size-3" />
              Status conflict
            </Badge>
          ) : (
            <Badge variant="outline" className="border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300">
              Needs matching
            </Badge>
          )}
          <Badge variant="secondary" className="text-xs capitalize">
            {message.email_type.replace(/_/g, ' ')}
          </Badge>
        </div>
        <span className="text-xs text-muted-foreground">
          {message.received_at ? new Date(message.received_at).toLocaleString() : ''}
        </span>
      </div>

      <div>
        <p className="font-semibold text-foreground">{message.subject}</p>
        <p className="text-xs text-muted-foreground">
          From {message.sender_name ? `${message.sender_name} ` : ''}
          {message.sender_email ? `<${message.sender_email}>` : ''}
          {message.extracted_company ? ` · Company: ${message.extracted_company}` : ''}
          {message.extracted_role ? ` · Role: ${message.extracted_role}` : ''}
        </p>
        <p className="mt-1 line-clamp-2 rounded bg-muted/40 p-1.5 text-xs text-muted-foreground">
          {message.snippet}
        </p>
        {message.conflict_reason ? (
          <p className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-400">
            {message.conflict_reason}
          </p>
        ) : null}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <select
          aria-label="Target application"
          value={selectedAppId}
          onChange={(e) => setSelectedAppId(e.target.value)}
          className="h-8 rounded-md border bg-background px-2 text-xs"
        >
          <option value="">Select application…</option>
          {applications.map((app) => (
            <option key={app.id} value={app.id}>
              {(app.company_name || 'Unknown') + ' — ' + (app.title || 'Untitled')} ({app.status})
            </option>
          ))}
        </select>
        <select
          aria-label="Status to apply"
          value={targetStatus}
          onChange={(e) => setTargetStatus(e.target.value)}
          className="h-8 rounded-md border bg-background px-2 text-xs"
        >
          {KANBAN_COLUMNS.map((col) => (
            <option key={col} value={col}>
              {KANBAN_COLUMN_META[col].label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <Button
          type="button"
          size="sm"
          className="h-8 px-2.5 text-xs"
          disabled={busy || !selectedAppId}
          onClick={() =>
            onResolve({
              messageId: message.id,
              action: 'link_and_apply',
              application_id: selectedAppId,
              override_status: targetStatus,
            })
          }
        >
          <CheckIcon className="mr-1 size-3" />
          Apply status
        </Button>
        {isConflict && selectedAppId ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            disabled={busy}
            onClick={() =>
              onResolve({
                messageId: message.id,
                action: 'keep_manual',
                application_id: selectedAppId,
              })
            }
          >
            Link & Keep Manual Status
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 px-2 text-xs text-muted-foreground"
          disabled={busy}
          onClick={() => onResolve({ messageId: message.id, action: 'dismiss' })}
        >
          <XIcon className="mr-1 size-3" />
          Dismiss
        </Button>
      </div>
    </div>
  )
}
