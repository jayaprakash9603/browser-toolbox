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
  CheckCircle2Icon,
  ClockIcon,
  EyeOffIcon,
  GripVerticalIcon,
  HashIcon,
  LockIcon,
  MailCheckIcon,
  SearchIcon,
  SlidersHorizontalIcon,
} from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'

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
  KANBAN_COLUMN_META,
  KANBAN_COLUMNS,
  kanbanColumnForStatus,
  type KanbanColumn,
} from './statusColumns'
import { JaEmptyState } from './layout/JaEmptyState'
import {
  JA_FIELD_CLASSES,
  JA_KANBAN_CARD_CLASSES,
  JA_KANBAN_COLUMN_CLASSES,
  JA_STAGE_PILL_ACTIVE,
  JA_STAGE_PILL_BASE,
} from './layout/tokens'
import { useMinWidth } from './layout/useMinWidth'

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
  toolbarLead,
}: {
  applications: ApplicationRow[]
  onSelect: (id: string) => void
  /** Stitch sub-toolbar lead control (Board / List / Review segment). */
  toolbarLead?: ReactNode
}) {
  const transition = useTransitionApplication()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [portalFilter, setPortalFilter] = useState('all')
  const [confirmFilter, setConfirmFilter] = useState<'all' | 'confirmed' | 'pending'>('all')
  const [hideEmpty, setHideEmpty] = useState(false)
  const [hideTerminal, setHideTerminal] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [focusColumn, setFocusColumn] = useState<KanbanColumn>('applied')
  const isMd = useMinWidth(768)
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
    setFocusColumn(col)
    const el = laneRefs.current[col]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })
    }
  }

  const activeCard = applications.find((row) => row.id === activeId)

  const filterCount =
    (portalFilter !== 'all' ? 1 : 0) +
    (confirmFilter !== 'all' ? 1 : 0) +
    (hideEmpty ? 1 : 0) +
    (hideTerminal ? 1 : 0) +
    (search.trim() ? 1 : 0)

  const boardColumns = isMd ? visibleColumns : visibleColumns.filter((col) => col === focusColumn)
  // Stitch: extra filter controls stay behind the Filters button at every width.
  const showFilters = filtersOpen

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {toolbarLead ? <div className="min-w-0 shrink-0">{toolbarLead}</div> : null}
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 sm:flex-1">
            <div className="relative min-w-[160px] w-[240px] max-w-full flex-1 sm:flex-none">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search role, company, skill..."
                className={`${JA_FIELD_CLASSES} rounded-md border-border bg-card pl-9 text-[13px]`}
              />
            </div>
            <select
              aria-label="Filter by confirmation"
              value={confirmFilter}
              onChange={(e) => setConfirmFilter(e.target.value as 'all' | 'confirmed' | 'pending')}
              className={`${JA_FIELD_CLASSES} hidden min-w-0 rounded-md border bg-card px-3 text-[13px] text-muted-foreground sm:inline-flex`}
            >
              <option value="all">All confirmations</option>
              <option value="confirmed">Confirmed only</option>
              <option value="pending">Unconfirmed</option>
            </select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={`ja-btn-secondary h-9 gap-2 rounded-md px-3 text-[13px] font-medium md:inline-flex ${filtersOpen ? 'bg-muted' : ''}`}
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
            >
              <SlidersHorizontalIcon className="size-4 text-muted-foreground" aria-hidden />
              <span className="hidden sm:inline">Filters</span>
              {filterCount > 0 ? ` (${filterCount})` : ''}
            </Button>
          </div>
        </div>

        {showFilters ? (
          <div className="flex flex-wrap items-center gap-2">
            {portals.length > 0 ? (
              <select
                aria-label="Filter by portal"
                value={portalFilter}
                onChange={(e) => setPortalFilter(e.target.value)}
                className={`${JA_FIELD_CLASSES} rounded-md border bg-card px-2 text-[13px] text-foreground`}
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
              className={`${JA_FIELD_CLASSES} rounded-md border bg-card px-2 text-[13px] text-foreground sm:hidden`}
            >
              <option value="all">All confirmations</option>
              <option value="confirmed">Confirmed only</option>
              <option value="pending">Unconfirmed</option>
            </select>
            <Button
              type="button"
              size="sm"
              variant={hideEmpty ? 'secondary' : 'ghost'}
              className="h-9 px-2 text-xs"
              onClick={() => setHideEmpty((v) => !v)}
            >
              <EyeOffIcon className="mr-1 size-3" />
              Hide empty
            </Button>
            <Button
              type="button"
              size="sm"
              variant={hideTerminal ? 'secondary' : 'ghost'}
              className="h-9 px-2 text-xs"
              onClick={() => setHideTerminal((v) => !v)}
            >
              Active only
            </Button>
          </div>
        ) : null}

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {KANBAN_COLUMNS.map((col) => {
            const meta = KANBAN_COLUMN_META[col]
            const count = byColumn[col].length
            const active = !isMd && col === focusColumn
            return (
              <button
                key={col}
                type="button"
                onClick={() => jumpToLane(col)}
                className={`${JA_STAGE_PILL_BASE} ${active ? JA_STAGE_PILL_ACTIVE : 'hover:border-border hover:text-foreground'}`}
              >
                <span className={`size-2 rounded-full ${meta.dotClass}`} />
                <span>{meta.shortLabel}</span>
                <span className="tabular-nums text-muted-foreground">{count}</span>
              </button>
            )
          })}
        </div>
      </div>

      <DndContext
        sensors={sensors}
        onDragStart={(event) => setActiveId(String(event.active.id))}
        onDragEnd={onDragEnd}
      >
        <div
          className={
            isMd
              ? 'flex min-h-0 flex-1 gap-4 overflow-x-auto pb-2 snap-x'
              : 'flex min-h-0 flex-1 flex-col overflow-y-auto'
          }
        >
          {boardColumns.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <JaEmptyState
                icon={SearchIcon}
                title="No matching applications"
                description="Try clearing a filter, or turn off “Hide empty”."
                compact
              />
            </div>
          ) : (
            boardColumns.map((column) => (
              <Column
                key={column}
                id={column}
                items={byColumn[column]}
                onSelect={onSelect}
                onQuickMove={(id, status) => void transition.mutateAsync({ id, status })}
                fullWidth={!isMd}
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
  fullWidth = false,
}: {
  id: KanbanColumn
  items: ApplicationRow[]
  onSelect: (id: string) => void
  onQuickMove: (id: string, status: KanbanColumn) => void
  laneRef: (el: HTMLDivElement | null) => void
  fullWidth?: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  const meta = KANBAN_COLUMN_META[id]

  return (
    <div
      ref={(el) => {
        setNodeRef(el)
        laneRef(el)
      }}
      className={`${JA_KANBAN_COLUMN_CLASSES} min-h-0 snap-start transition-colors ${isOver ? 'ring-2 ring-primary/30' : ''} ${fullWidth ? 'w-full' : 'w-[min(16.5rem,calc(50%-0.5rem))] min-w-[220px] lg:w-[264px] lg:min-w-[264px]'}`}
    >
      <div className="flex items-center justify-between px-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`size-2 shrink-0 rounded-full ${meta.dotClass}`} />
          <span className="truncate text-sm font-semibold text-foreground">{meta.label}</span>
        </div>
        <span className="text-xs font-medium tabular-nums text-muted-foreground">{items.length}</span>
      </div>
      <SortableContext id={id} items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto">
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
      className={`group cursor-grab text-left text-xs active:cursor-grabbing ${JA_KANBAN_CARD_CLASSES}`}
    >
      <div className="flex items-start justify-between gap-1">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded bg-muted text-[11px] font-semibold text-foreground/80">
            {companyInitials(row.company_name, row.title)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-foreground">
              {row.title ?? 'Untitled role'}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {[row.company_name || 'Unknown company', row.job_location || row.work_mode]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
        {onQuickMove ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Move stage"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className="shrink-0 text-muted-foreground opacity-70 hover:text-foreground"
              >
                <GripVerticalIcon className="size-4" />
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
        ) : (
          <GripVerticalIcon className="size-4 shrink-0 text-muted-foreground/50" aria-hidden />
        )}
        {row.manual_status_override ? (
          <LockIcon className="sr-only" aria-label="Status manually set" />
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        {confidencePct !== null ? (
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
            {confidencePct}% match
          </span>
        ) : (
          <span />
        )}
        <span className="text-[11px] tabular-nums text-muted-foreground">{dateLabel ?? '—'}</span>
      </div>

      {row.portal_name ? (
        <div className="flex flex-wrap gap-1">
          <span className="rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
            {row.portal_name}
          </span>
        </div>
      ) : null}

      <div className="mt-1 flex flex-wrap items-center gap-1">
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

    </div>
  )
}
