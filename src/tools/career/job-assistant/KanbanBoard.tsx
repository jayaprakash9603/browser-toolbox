import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  EyeOffIcon,
  GlobeIcon,
  HashIcon,
  LockIcon,
  MailCheckIcon,
  MapPinIcon,
  MoreHorizontalIcon,
  SearchIcon,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { Input } from '@/shared/components/ui/input'

import { type ApplicationRow, useTransitionApplication } from './api'
import {
  formatStatusLabel,
  KANBAN_COLUMN_META,
  KANBAN_COLUMNS,
  kanbanColumnForStatus,
  type KanbanColumn,
} from './statusColumns'
import { JaEmptyState } from './layout/JaEmptyState'

function companyInitials(company?: string | null, title?: string | null): string {
  const src = (company || title || '?').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return src.slice(0, 2).toUpperCase()
}

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function KanbanBoard({
  applications,
  onSelect,
}: {
  applications: ApplicationRow[]
  onSelect: (id: string) => void
}) {
  const transition = useTransitionApplication()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [portalFilter, setPortalFilter] = useState('all')
  const [confirmFilter, setConfirmFilter] = useState<'all' | 'confirmed' | 'pending'>('all')
  const [hideEmpty, setHideEmpty] = useState(false)
  const [hideTerminal, setHideTerminal] = useState(false)
  const laneRefs = useRef<Partial<Record<KanbanColumn, HTMLDivElement | null>>>({})

  // Pointer drag for mouse/touch, keyboard drag (Space/Enter to lift, arrows to move, Space/Enter to drop)
  // so the board is operable without a pointer, as the Job Assistant spec requires.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const portals = useMemo(() => {
    const set = new Set<string>()
    for (const app of applications) {
      const p = app.portal_name || app.applied_via
      if (p) set.add(p)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [applications])

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase()
    return applications.filter((row) => {
      if (portalFilter !== 'all' && (row.portal_name || row.applied_via || '') !== portalFilter) {
        return false
      }
      const isConfirmed =
        row.status === 'confirmed' ||
        row.email_confirmation_status === 'confirmed' ||
        Boolean(row.confirmation_received_at)
      if (confirmFilter === 'confirmed' && !isConfirmed) return false
      if (confirmFilter === 'pending' && isConfirmed) return false
      if (!q) return true
      return (
        (row.title ?? '').toLowerCase().includes(q) ||
        (row.company_name ?? '').toLowerCase().includes(q) ||
        (row.portal_name ?? '').toLowerCase().includes(q) ||
        (row.job_location ?? '').toLowerCase().includes(q) ||
        (row.external_application_id ?? '').toLowerCase().includes(q) ||
        (row.required_skills ?? []).some((s) => s.toLowerCase().includes(q))
      )
    })
  }, [applications, search, portalFilter, confirmFilter])

  const byColumn = useMemo(() => {
    const map = Object.fromEntries(KANBAN_COLUMNS.map((c) => [c, [] as ApplicationRow[]])) as Record<
      KanbanColumn,
      ApplicationRow[]
    >
    for (const row of filteredApps) {
      map[kanbanColumnForStatus(row.status)].push(row)
    }
    return map
  }, [filteredApps])

  const visibleColumns = useMemo(
    () =>
      KANBAN_COLUMNS.filter((col) => {
        if (hideTerminal && KANBAN_COLUMN_META[col].terminal) return false
        if (hideEmpty && byColumn[col].length === 0) return false
        return true
      }),
    [byColumn, hideEmpty, hideTerminal],
  )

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
    if (!row || kanbanColumnForStatus(row.status) === status) return
    void transition.mutateAsync({ id: appId, status })
  }

  const jumpToLane = (col: KanbanColumn) => {
    const el = laneRefs.current[col]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })
    }
  }

  const activeCard = applications.find((row) => row.id === activeId)

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {/* Compact filter + stage jump toolbar */}
      <div className="flex shrink-0 flex-col gap-1.5 rounded-lg border border-border/60 bg-card/60 p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative min-w-[140px] flex-1">
            <SearchIcon className="pointer-events-none absolute left-2 top-1.5 size-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search role, company, skill, ID…"
              className="h-8 pl-7 text-xs"
            />
          </div>
          {portals.length > 0 ? (
            <select
              aria-label="Filter by portal"
              value={portalFilter}
              onChange={(e) => setPortalFilter(e.target.value)}
              className="h-8 rounded-md border bg-background px-2 text-xs text-foreground"
            >
              <option value="all">All portals</option>
              {portals.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          ) : null}
          <select
            aria-label="Filter by confirmation"
            value={confirmFilter}
            onChange={(e) => setConfirmFilter(e.target.value as 'all' | 'confirmed' | 'pending')}
            className="h-8 rounded-md border bg-background px-2 text-xs text-foreground"
          >
            <option value="all">All confirmations</option>
            <option value="confirmed">Confirmed only</option>
            <option value="pending">Unconfirmed</option>
          </select>
          <Button
            type="button"
            size="sm"
            variant={hideEmpty ? 'secondary' : 'ghost'}
            className="h-8 px-2 text-xs"
            onClick={() => setHideEmpty((v) => !v)}
          >
            <EyeOffIcon className="mr-1 size-3" />
            Hide empty
          </Button>
          <Button
            type="button"
            size="sm"
            variant={hideTerminal ? 'secondary' : 'ghost'}
            className="h-8 px-2 text-xs"
            onClick={() => setHideTerminal((v) => !v)}
          >
            Active only
          </Button>
        </div>

        {/* Horizontal stage-jump pill strip */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {KANBAN_COLUMNS.map((col) => {
            const meta = KANBAN_COLUMN_META[col]
            const count = byColumn[col].length
            return (
              <button
                key={col}
                type="button"
                onClick={() => jumpToLane(col)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/80 px-2 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                <span className={`size-1.5 rounded-full ${meta.dotClass}`} />
                <span>{meta.shortLabel}</span>
                <span className="tabular-nums text-foreground/80">{count}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Horizontally scrollable 9-stage Kanban lanes */}
      <DndContext
        sensors={sensors}
        onDragStart={(event) => setActiveId(String(event.active.id))}
        onDragEnd={onDragEnd}
      >
        <div className="flex min-h-0 flex-1 gap-2.5 overflow-x-auto pb-2 snap-x">
          {visibleColumns.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <JaEmptyState
                icon={SearchIcon}
                title="No matching applications"
                description="Try clearing a filter, or turn off “Hide empty”."
                compact
              />
            </div>
          ) : (
            visibleColumns.map((column) => (
              <Column
                key={column}
                id={column}
                items={byColumn[column]}
                onSelect={onSelect}
                onQuickMove={(id, status) => void transition.mutateAsync({ id, status })}
                laneRef={(el) => {
                  laneRefs.current[column] = el
                }}
              />
            ))
          )}
        </div>
        <DragOverlay>{activeCard ? <CardPreview row={activeCard} /> : null}</DragOverlay>
      </DndContext>
    </div>
  )
}

function Column({
  id,
  items,
  onSelect,
  onQuickMove,
  laneRef,
}: {
  id: KanbanColumn
  items: ApplicationRow[]
  onSelect: (id: string) => void
  onQuickMove: (id: string, status: KanbanColumn) => void
  laneRef: (el: HTMLDivElement | null) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  const meta = KANBAN_COLUMN_META[id]

  return (
    <div
      ref={(el) => {
        setNodeRef(el)
        laneRef(el)
      }}
      className={`flex min-h-0 w-[252px] shrink-0 snap-start flex-col rounded-lg border border-t-2 bg-muted/20 transition-colors ${meta.accentBorderClass} ${isOver ? 'bg-primary/5 ring-2 ring-primary/40' : ''}`}
    >
      <div className="flex items-center justify-between border-b px-2.5 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`size-2 shrink-0 rounded-full ${meta.dotClass}`} />
          <span className="truncate text-xs font-semibold text-foreground">{meta.label}</span>
        </div>
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
          {items.length}
        </span>
      </div>
      <SortableContext id={id} items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul className="min-h-24 flex-1 space-y-2 overflow-y-auto p-2">
          {items.length === 0 ? (
            <li className="rounded-md border border-dashed border-border/50 px-2 py-5 text-center text-xs text-muted-foreground/70">
              Drop here
            </li>
          ) : (
            items.map((row) => (
              <SortableCard
                key={row.id}
                row={row}
                onSelect={onSelect}
                onQuickMove={onQuickMove}
              />
            ))
          )}
        </ul>
      </SortableContext>
    </div>
  )
}

function SortableCard({
  row,
  onSelect,
  onQuickMove,
}: {
  row: ApplicationRow
  onSelect: (id: string) => void
  onQuickMove: (id: string, status: KanbanColumn) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: row.id,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  }
  return (
    <li ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <CardPreview row={row} onSelect={onSelect} onQuickMove={onQuickMove} />
    </li>
  )
}

function CardPreview({
  row,
  onSelect,
  onQuickMove,
}: {
  row: ApplicationRow
  onSelect?: (id: string) => void
  onQuickMove?: (id: string, status: KanbanColumn) => void
}) {
  const emailConfirmed = row.email_confirmation_status === 'confirmed'
  const browserConfirmed =
    !emailConfirmed && (row.status === 'confirmed' || Boolean(row.confirmation_received_at))
  const dateLabel = formatShortDate(row.applied_at || row.created_at)
  const skills = (row.required_skills ?? []).slice(0, 3)
  const refId = row.external_application_id || row.confirmation_reference || row.requisition_id
  const confidencePct =
    row.detection_confidence != null
      ? Math.round(row.detection_confidence <= 1 ? row.detection_confidence * 100 : row.detection_confidence)
      : null

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect?.(row.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect?.(row.id)
        }
      }}
      className="group cursor-grab rounded-lg border border-border/70 bg-card p-2.5 text-left text-xs shadow-sm transition-all hover:border-primary/40 hover:shadow active:cursor-grabbing"
    >
      {/* Top row: monogram + company + role + quick actions */}
      <div className="flex items-start gap-2">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary">
          {companyInitials(row.company_name, row.title)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <p className="truncate text-xs font-medium text-muted-foreground">
              {row.company_name || 'Unknown company'}
            </p>
            {row.manual_status_override ? (
              <LockIcon
                className="size-2.5 shrink-0 text-muted-foreground/80"
                aria-label="Manual status lock"
              />
            ) : null}
          </div>
          <p className="line-clamp-2 font-semibold leading-snug text-foreground">
            {row.title ?? 'Untitled role'}
          </p>
        </div>
        {onQuickMove ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Move stage"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className="rounded p-0.5 text-muted-foreground opacity-60 transition-opacity hover:bg-muted hover:text-foreground group-hover:opacity-100"
              >
                <MoreHorizontalIcon className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-44"
              onClick={(e) => e.stopPropagation()}
            >
              <DropdownMenuLabel className="text-xs">Move to stage</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {KANBAN_COLUMNS.map((col) => (
                <DropdownMenuItem
                  key={col}
                  className="text-xs"
                  disabled={kanbanColumnForStatus(row.status) === col}
                  onSelect={() => onQuickMove(row.id, col)}
                >
                  <span className={`mr-2 size-2 rounded-full ${KANBAN_COLUMN_META[col].dotClass}`} />
                  {KANBAN_COLUMN_META[col].label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {/* Location / portal / work mode */}
      <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        {row.portal_name ? (
          <span className="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 font-medium text-foreground/80">
            <GlobeIcon className="size-2.5" />
            {row.portal_name}
          </span>
        ) : null}
        {row.work_mode ? (
          <span className="rounded bg-muted/70 px-1.5 py-0.5 capitalize">{row.work_mode}</span>
        ) : null}
        {row.job_location ? (
          <span className="inline-flex max-w-[130px] items-center gap-0.5 truncate">
            <MapPinIcon className="size-2.5 shrink-0" />
            <span className="truncate">{row.job_location}</span>
          </span>
        ) : null}
      </div>

      {/* Confirmation + Reference ID */}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {emailConfirmed ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <MailCheckIcon className="size-2.5" />
            Email confirmed
          </span>
        ) : browserConfirmed ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/15 px-1.5 py-0.5 text-xs font-medium text-teal-700 dark:text-teal-300">
            <CheckCircle2Icon className="size-2.5" />
            Confirmed
          </span>
        ) : row.status === 'applied' ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
            <ClockIcon className="size-2.5" />
            Awaiting confirmation
          </span>
        ) : null}
        {refId ? (
          <span className="inline-flex max-w-[115px] items-center gap-0.5 truncate rounded bg-muted/70 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
            <HashIcon className="size-2.5 shrink-0" />
            <span className="truncate">{refId}</span>
          </span>
        ) : null}
      </div>

      {/* Top required skills */}
      {skills.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {skills.map((skill) => (
            <Badge
              key={skill}
              variant="secondary"
              className="h-4 px-1.5 text-xs font-normal"
            >
              {skill}
            </Badge>
          ))}
        </div>
      ) : null}

      {/* Latest email snippet */}
      {row.latest_email_summary ? (
        <p className="mt-2 line-clamp-2 rounded bg-muted/50 px-1.5 py-1 text-xs text-muted-foreground">
          {row.latest_email_summary}
        </p>
      ) : null}

      {/* Footer: date + confidence */}
      <div className="mt-2 flex items-center justify-between border-t border-border/40 pt-1.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <CalendarIcon className="size-2.5" />
          {dateLabel ?? formatStatusLabel(row.status)}
        </span>
        {confidencePct !== null ? (
          <span className="tabular-nums text-muted-foreground/80">{confidencePct}% match</span>
        ) : null}
      </div>
    </div>
  )
}
