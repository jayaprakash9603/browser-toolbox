import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMemo, useState } from 'react'

import { type ApplicationRow, useTransitionApplication } from './api'
import { KANBAN_COLUMNS, kanbanColumnForStatus, type KanbanColumn } from './statusColumns'

export function KanbanBoard({
  applications,
  onSelect,
}: {
  applications: ApplicationRow[]
  onSelect: (id: string) => void
}) {
  const transition = useTransitionApplication()
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const byColumn = useMemo(() => {
    const map = Object.fromEntries(KANBAN_COLUMNS.map((c) => [c, [] as ApplicationRow[]])) as Record<
      KanbanColumn,
      ApplicationRow[]
    >
    for (const row of applications) {
      map[kanbanColumnForStatus(row.status)].push(row)
    }
    return map
  }, [applications])

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)
    if (!over) return
    const appId = String(active.id)
    let status = String(over.id)
    if (!(KANBAN_COLUMNS as readonly string[]).includes(status)) {
      const overApp = applications.find((row) => row.id === status)
      if (!overApp) return
      status = kanbanColumnForStatus(overApp.status)
    }
    const row = applications.find((item) => item.id === appId)
    if (!row || row.status === status) return
    void transition.mutateAsync({ id: appId, status })
  }

  const activeCard = applications.find((row) => row.id === activeId)

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(event) => setActiveId(String(event.active.id))}
      onDragEnd={onDragEnd}
    >
      <div className="grid h-full min-h-0 grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
        {KANBAN_COLUMNS.map((column) => (
          <Column key={column} id={column} title={column} items={byColumn[column]} onSelect={onSelect} />
        ))}
      </div>
      <DragOverlay>{activeCard ? <CardPreview row={activeCard} /> : null}</DragOverlay>
    </DndContext>
  )
}

function Column({
  id,
  title,
  items,
  onSelect,
}: {
  id: KanbanColumn
  title: string
  items: ApplicationRow[]
  onSelect: (id: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-0 flex-col rounded-lg border bg-muted/20 ${isOver ? 'ring-2 ring-primary/40' : ''}`}
    >
      <div className="border-b px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title} ({items.length})
      </div>
      <SortableContext id={id} items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul className="min-h-24 flex-1 space-y-1 overflow-auto p-1">
          {items.map((row) => (
            <SortableCard key={row.id} row={row} onSelect={onSelect} />
          ))}
        </ul>
      </SortableContext>
    </div>
  )
}

function SortableCard({
  row,
  onSelect,
}: {
  row: ApplicationRow
  onSelect: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: row.id,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }
  return (
    <li ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <button type="button" className="w-full text-left" onClick={() => onSelect(row.id)}>
        <CardPreview row={row} />
      </button>
    </li>
  )
}

function CardPreview({ row }: { row: ApplicationRow }) {
  return (
    <div className="cursor-grab rounded-md border bg-card p-2 text-xs shadow-sm active:cursor-grabbing">
      <p className="font-medium">{row.title ?? 'Untitled'}</p>
      <p className="text-muted-foreground">{row.status}</p>
    </div>
  )
}