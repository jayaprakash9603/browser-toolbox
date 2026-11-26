/** Full 9-stage Kanban status pipeline with backward-compatible mapping. */
export const KANBAN_COLUMNS = [
  'saved',
  'applied',
  'confirmed',
  'assessment',
  'interview_scheduled',
  'interviewing',
  'offer',
  'rejected',
  'withdrawn',
] as const

export type KanbanColumn = (typeof KANBAN_COLUMNS)[number]

export interface KanbanColumnMeta {
  id: KanbanColumn
  label: string
  shortLabel: string
  dotClass: string
  badgeClass: string
  accentBorderClass: string
  terminal?: boolean
}

export const KANBAN_COLUMN_META: Record<KanbanColumn, KanbanColumnMeta> = {
  saved: {
    id: 'saved',
    label: 'Saved',
    shortLabel: 'Saved',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25',
    accentBorderClass: 'border-t-slate-400',
  },
  applied: {
    id: 'applied',
    label: 'Applied',
    shortLabel: 'Applied',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25',
    accentBorderClass: 'border-t-blue-500',
  },
  confirmed: {
    id: 'confirmed',
    label: 'Confirmed',
    shortLabel: 'Confirmed',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    accentBorderClass: 'border-t-emerald-500',
  },
  assessment: {
    id: 'assessment',
    label: 'Assessment',
    shortLabel: 'Assess',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
    accentBorderClass: 'border-t-amber-500',
  },
  interview_scheduled: {
    id: 'interview_scheduled',
    label: 'Interview Scheduled',
    shortLabel: 'Scheduled',
    dotClass: 'bg-indigo-500',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
    accentBorderClass: 'border-t-indigo-500',
  },
  interviewing: {
    id: 'interviewing',
    label: 'Interviewing',
    shortLabel: 'Interview',
    dotClass: 'bg-violet-500',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/25',
    accentBorderClass: 'border-t-violet-500',
  },
  offer: {
    id: 'offer',
    label: 'Offer',
    shortLabel: 'Offer',
    dotClass: 'bg-green-500',
    badgeClass: 'bg-green-500/15 text-green-700 dark:text-green-300 border-green-500/25',
    accentBorderClass: 'border-t-green-500',
  },
  rejected: {
    id: 'rejected',
    label: 'Rejected',
    shortLabel: 'Rejected',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25',
    accentBorderClass: 'border-t-rose-500',
    terminal: true,
  },
  withdrawn: {
    id: 'withdrawn',
    label: 'Withdrawn',
    shortLabel: 'Withdrawn',
    dotClass: 'bg-zinc-400',
    badgeClass: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300 border-zinc-500/25',
    accentBorderClass: 'border-t-zinc-400',
    terminal: true,
  },
}

/** Maps backend `status` values (including legacy statuses) onto a visible Kanban column. */
export function kanbanColumnForStatus(status: string): KanbanColumn {
  if ((KANBAN_COLUMNS as readonly string[]).includes(status)) return status as KanbanColumn
  if (status === 'screening') return 'interviewing'
  if (status === 'accepted') return 'offer'
  if (status === 'ghosted') return 'withdrawn'
  return 'saved'
}

export function formatStatusLabel(status: string): string {
  const col = KANBAN_COLUMN_META[status as KanbanColumn]
  if (col) return col.label
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}
