/** Kanban columns shown in the pipeline view (subset of full application statuses). */
export const KANBAN_COLUMNS = ['saved', 'applied', 'interviewing', 'offer', 'rejected'] as const

export type KanbanColumn = (typeof KANBAN_COLUMNS)[number]

/** Maps backend `status` values onto a visible Kanban column. */
export function kanbanColumnForStatus(status: string): KanbanColumn {
  if ((KANBAN_COLUMNS as readonly string[]).includes(status)) return status as KanbanColumn
  if (status === 'screening' || status === 'assessment') return 'applied'
  if (status === 'accepted') return 'offer'
  if (status === 'withdrawn' || status === 'ghosted') return 'rejected'
  return 'saved'
}