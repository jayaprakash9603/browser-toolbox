import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { dayNumber, monthSpans, type MonthSpan } from '@/core/roadmap/dates'
import {
  documentRange,
  itemRanges,
  itemsInWindow,
  todayDay,
  weightedProgress,
  type ItemRange,
} from '@/core/roadmap/derive'
import type {
  RoadmapDocument,
  RoadmapItem,
  RoadmapLaneColor,
  RoadmapStatus,
  RoadmapView,
} from '@/core/roadmap/types'
import { cn } from '@/shared/utils/cn'

/* ---------- Shared styles ---------- */

interface LaneStyle {
  /** Solid bar fill and text colour. */
  bar: string
  dot: string
  accent: string
  soft: string
  text: string
}

// Literal class names only: Tailwind must see each string to generate it.
const LANE_STYLE: Record<RoadmapLaneColor, LaneStyle> = {
  indigo: {
    bar: 'bg-indigo-500 text-white',
    dot: 'bg-indigo-500',
    accent: 'border-l-indigo-500',
    soft: 'bg-indigo-500/10',
    text: 'text-indigo-700 dark:text-indigo-300',
  },
  violet: {
    bar: 'bg-violet-500 text-white',
    dot: 'bg-violet-500',
    accent: 'border-l-violet-500',
    soft: 'bg-violet-500/10',
    text: 'text-violet-700 dark:text-violet-300',
  },
  cyan: {
    bar: 'bg-cyan-500 text-white',
    dot: 'bg-cyan-500',
    accent: 'border-l-cyan-500',
    soft: 'bg-cyan-500/10',
    text: 'text-cyan-700 dark:text-cyan-300',
  },
  emerald: {
    bar: 'bg-emerald-500 text-white',
    dot: 'bg-emerald-500',
    accent: 'border-l-emerald-500',
    soft: 'bg-emerald-500/10',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  amber: {
    bar: 'bg-amber-400 text-amber-950',
    dot: 'bg-amber-400',
    accent: 'border-l-amber-400',
    soft: 'bg-amber-500/10',
    text: 'text-amber-700 dark:text-amber-300',
  },
  rose: {
    bar: 'bg-rose-500 text-white',
    dot: 'bg-rose-500',
    accent: 'border-l-rose-500',
    soft: 'bg-rose-500/10',
    text: 'text-rose-700 dark:text-rose-300',
  },
}

const STATUS_CLASS: Record<RoadmapStatus, string> = {
  'not-started': 'bg-muted text-muted-foreground',
  'in-progress': 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  done: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  blocked: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
}

const pct = (value: number, total: number) => `${(value / total) * 100}%`

function laneOf(doc: RoadmapDocument, id: string) {
  return doc.lanes.find((lane) => lane.id === id)
}

function monthLabel(span: MonthSpan): string {
  return new Date(Date.UTC(span.year, span.month, 1)).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** Greedy row packing: items in one lane that overlap in time go on separate rows. */
function packRows(ranges: readonly ItemRange[]): Map<string, number> {
  const rowEnds: number[] = []
  const rows = new Map<string, number>()
  const sorted = [...ranges].sort((a, b) => a.startDay - b.startDay || a.endDay - b.endDay)
  for (const range of sorted) {
    let row = rowEnds.findIndex((end) => end < range.startDay)
    if (row === -1) {
      row = rowEnds.length
      rowEnds.push(range.endDay)
    } else {
      rowEnds[row] = range.endDay
    }
    rows.set(range.item.id, row)
  }
  return rows
}

function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-muted', className)}>
      <div className="h-full rounded-full bg-primary" style={{ width: `${value}%` }} />
    </div>
  )
}

function StatusChip({ status }: { status: RoadmapStatus }) {
  const { t } = useTranslation()
  return (
    <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', STATUS_CLASS[status])}>
      {t(`roadmap.status.${status}`)}
    </span>
  )
}

/* ---------- Timeline: lanes as rows, months across the top ---------- */

const TIMELINE_ROW = 44

export function TimelineView({ doc }: { doc: RoadmapDocument }) {
  const { t } = useTranslation()
  const { startDay, endDay } = documentRange(doc)
  const total = endDay - startDay + 1
  const months = monthSpans(startDay, endDay)
  const today = todayDay()
  const ranges = itemRanges(doc.items)
  const milestones = doc.milestones.flatMap((milestone) => {
    const day = dayNumber(milestone.date)
    return day === null || day < startDay || day > endDay ? [] : [{ milestone, day }]
  })

  const todayLine =
    today >= startDay && today <= endDay ? (
      <span
        className="pointer-events-none absolute inset-y-0 w-px bg-primary/70"
        style={{ left: pct(today - startDay, total) }}
        aria-hidden="true"
      />
    ) : null

  return (
    <div className="min-w-[960px] text-sm">
      <div className="sticky top-0 z-10 flex border-b bg-background">
        <div className="w-52 shrink-0 border-r px-3 py-2 text-xs font-medium text-muted-foreground">
          {t('roadmap.lanes')}
        </div>
        <div className="relative h-9 flex-1">
          {months.map((span) => (
            <div
              key={span.key}
              className="absolute inset-y-0 truncate border-l px-2 py-2 text-xs text-muted-foreground"
              style={{
                left: pct(span.startDay - startDay, total),
                width: pct(span.endDay - span.startDay + 1, total),
              }}
            >
              {monthLabel(span)}
            </div>
          ))}
        </div>
      </div>

      {milestones.length > 0 ? (
        <div className="flex border-b">
          <div className="flex w-52 shrink-0 items-center border-r px-3 py-2 text-xs font-medium text-muted-foreground">
            {t('roadmap.milestones')}
          </div>
          <div className="relative h-12 flex-1">
            {todayLine}
            {milestones.map(({ milestone, day }) => (
              <div
                key={milestone.id}
                className="absolute top-1/2 flex -translate-y-1/2 items-center gap-1.5"
                style={{ left: pct(day - startDay, total) }}
                title={`${milestone.title} · ${milestone.date}`}
              >
                <span
                  className="size-3 -translate-x-1/2 rotate-45 bg-foreground"
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap text-xs">{milestone.title}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {doc.lanes.map((lane) => {
        const laneRanges = ranges.filter((range) => range.item.lane === lane.id)
        const rows = packRows(laneRanges)
        const rowCount = rows.size === 0 ? 1 : Math.max(...rows.values()) + 1
        const style = LANE_STYLE[lane.color]
        return (
          <div key={lane.id} className="flex border-b">
            <div className="flex w-52 shrink-0 items-center gap-2 border-r px-3 py-2">
              <span
                className={cn('size-2.5 shrink-0 rounded-full', style.dot)}
                aria-hidden="true"
              />
              <span className="truncate font-medium">{lane.title}</span>
            </div>
            <div className="relative flex-1" style={{ height: rowCount * TIMELINE_ROW + 12 }}>
              {todayLine}
              {laneRanges.map(({ item, startDay: start, endDay: end }) => {
                const row = rows.get(item.id) ?? 0
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'absolute flex h-9 items-center overflow-hidden rounded-md px-2 text-xs font-medium shadow-sm',
                      style.bar,
                      item.status === 'blocked' && 'ring-2 ring-rose-500 ring-offset-1',
                    )}
                    style={{
                      top: 6 + row * TIMELINE_ROW,
                      left: pct(start - startDay, total),
                      width: pct(end - start + 1, total),
                    }}
                    title={`${item.title} · ${item.start} → ${item.end} · ${item.progress}%`}
                  >
                    <span
                      className="absolute inset-y-0 left-0 bg-white/30"
                      style={{ width: `${item.progress}%` }}
                      aria-hidden="true"
                    />
                    <span className="relative truncate">{item.title}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ---------- Gantt: task list on the left, day-scaled bars with dependency arrows ---------- */

const GANTT_PX_PER_DAY = 4
const GANTT_ROW = 36
const GANTT_HEAD = 32

export function GanttView({ doc }: { doc: RoadmapDocument }) {
  const { t } = useTranslation()
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const { startDay, endDay } = documentRange(doc)
  const width = (endDay - startDay + 1) * GANTT_PX_PER_DAY
  const months = monthSpans(startDay, endDay)
  const today = todayDay()

  const allRanges = itemRanges(doc.items)
  // Group by lane so each lane reads as one block of tasks, sorted by start date.
  const ordered = doc.lanes.flatMap((lane) =>
    allRanges
      .filter((range) => range.item.lane === lane.id)
      .sort((a, b) => a.startDay - b.startDay),
  )
  const rowOf = new Map(ordered.map((range, index) => [range.item.id, index]))
  const byId = new Map(ordered.map((range) => [range.item.id, range]))

  const milestones = doc.milestones.flatMap((milestone) => {
    const day = dayNumber(milestone.date)
    return day === null || day < startDay || day > endDay ? [] : [{ milestone, day }]
  })
  const bodyHeight = (ordered.length + milestones.length) * GANTT_ROW

  const edges = doc.dependencies.flatMap((dep) => {
    const from = byId.get(dep.from)
    const to = byId.get(dep.to)
    if (!from || !to) return []
    const x1 = (from.endDay + 1 - startDay) * GANTT_PX_PER_DAY
    const y1 = GANTT_HEAD + (rowOf.get(dep.from) ?? 0) * GANTT_ROW + GANTT_ROW / 2
    const x2 = (to.startDay - startDay) * GANTT_PX_PER_DAY
    const y2 = GANTT_HEAD + (rowOf.get(dep.to) ?? 0) * GANTT_ROW + GANTT_ROW / 2
    return [
      {
        key: `${dep.from}->${dep.to}`,
        d: `M ${x1} ${y1} C ${x1 + 14} ${y1}, ${x2 - 14} ${y2}, ${x2} ${y2}`,
      },
    ]
  })

  return (
    <div className="flex min-w-max text-sm">
      <div className="w-64 shrink-0 border-r">
        <div
          className="flex items-center border-b px-3 text-xs font-medium text-muted-foreground"
          style={{ height: GANTT_HEAD }}
        >
          {t('roadmap.task')}
        </div>
        {ordered.map(({ item }) => (
          <div
            key={item.id}
            className="flex items-center gap-2 border-b px-3"
            style={{ height: GANTT_ROW }}
            title={item.title}
          >
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                LANE_STYLE[laneOf(doc, item.lane)?.color ?? 'indigo'].dot,
              )}
              aria-hidden="true"
            />
            <span className="truncate">{item.title}</span>
          </div>
        ))}
        {milestones.map(({ milestone }) => (
          <div
            key={milestone.id}
            className="flex items-center gap-2 border-b px-3 text-xs text-muted-foreground"
            style={{ height: GANTT_ROW }}
          >
            <span className="size-2.5 shrink-0 rotate-45 bg-foreground" aria-hidden="true" />
            <span className="truncate">{milestone.title}</span>
          </div>
        ))}
      </div>

      <div className="relative" style={{ width }}>
        <div className="relative border-b" style={{ height: GANTT_HEAD }}>
          {months.map((span) => (
            <div
              key={span.key}
              className="absolute inset-y-0 truncate border-l px-2 py-2 text-xs text-muted-foreground"
              style={{ left: (span.startDay - startDay) * GANTT_PX_PER_DAY }}
            >
              {monthLabel(span)}
            </div>
          ))}
        </div>

        <div className="relative" style={{ height: bodyHeight }}>
          {months.map((span) => (
            <span
              key={span.key}
              className="absolute inset-y-0 w-px bg-border/70"
              style={{ left: (span.startDay - startDay) * GANTT_PX_PER_DAY }}
              aria-hidden="true"
            />
          ))}
          {ordered.map(({ item, startDay: start, endDay: end }, index) => (
            <div
              key={item.id}
              className={cn(
                'absolute flex items-center overflow-hidden rounded-md px-2 text-[11px] font-medium shadow-sm',
                LANE_STYLE[laneOf(doc, item.lane)?.color ?? 'indigo'].bar,
                item.status === 'blocked' && 'ring-2 ring-rose-500 ring-offset-1',
              )}
              style={{
                top: index * GANTT_ROW + 8,
                height: GANTT_ROW - 16,
                left: (start - startDay) * GANTT_PX_PER_DAY,
                width: Math.max(8, (end - start + 1) * GANTT_PX_PER_DAY),
              }}
              title={`${item.title} · ${item.start} → ${item.end} · ${item.progress}%`}
            >
              <span
                className="absolute inset-y-0 left-0 bg-white/30"
                style={{ width: `${item.progress}%` }}
                aria-hidden="true"
              />
              <span className="relative truncate">{item.title}</span>
            </div>
          ))}
          {milestones.map(({ milestone, day }, index) => (
            <span
              key={milestone.id}
              className="absolute size-3 -translate-x-1/2 rotate-45 bg-foreground"
              style={{
                top: (ordered.length + index) * GANTT_ROW + GANTT_ROW / 2 - 6,
                left: (day - startDay) * GANTT_PX_PER_DAY,
              }}
              title={`${milestone.title} · ${milestone.date}`}
              aria-hidden="true"
            />
          ))}
        </div>

        <svg
          className="pointer-events-none absolute left-0 top-0 text-muted-foreground"
          width={width}
          height={GANTT_HEAD + bodyHeight}
          aria-hidden="true"
        >
          <defs>
            <marker
              id={`${uid}-arrow`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10 z" fill="currentColor" />
            </marker>
          </defs>
          {edges.map((edge) => (
            <path
              key={edge.key}
              d={edge.d}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              markerEnd={`url(#${uid}-arrow)`}
            />
          ))}
          {today >= startDay && today <= endDay ? (
            <line
              x1={(today - startDay) * GANTT_PX_PER_DAY}
              x2={(today - startDay) * GANTT_PX_PER_DAY}
              y1={0}
              y2={GANTT_HEAD + bodyHeight}
              className="stroke-primary"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
          ) : null}
        </svg>
      </div>
    </div>
  )
}

/* ---------- Yearly calendar: one card per month ---------- */

export function CalendarView({ doc }: { doc: RoadmapDocument }) {
  const { startDay, endDay } = documentRange(doc)
  const months = monthSpans(startDay, endDay)
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {months.map((span) => (
        <MonthCard key={span.key} doc={doc} span={span} />
      ))}
    </div>
  )
}

function MonthCard({ doc, span }: { doc: RoadmapDocument; span: MonthSpan }) {
  const { t } = useTranslation()
  const items = itemsInWindow(doc.items, span.startDay, span.endDay)
  const milestones = doc.milestones.filter((milestone) => {
    const day = dayNumber(milestone.date)
    return day !== null && day >= span.startDay && day <= span.endDay
  })
  const progress = weightedProgress(items)
  const label = monthLabel(span)

  return (
    <section className="flex flex-col rounded-lg border bg-card p-3" aria-label={label}>
      <header className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{label}</h3>
        <span className="text-xs text-muted-foreground">
          {t('roadmap.itemCount', { count: items.length })}
        </span>
      </header>
      <ProgressBar value={progress} className="mt-2" />
      <ul className="mt-3 flex flex-col gap-1.5">
        {items.map((item) => (
          <CalendarItem key={item.id} doc={doc} item={item} />
        ))}
        {items.length === 0 ? (
          <li className="text-xs text-muted-foreground">{t('roadmap.noItemsThisMonth')}</li>
        ) : null}
      </ul>
      {milestones.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1 border-t pt-2">
          {milestones.map((milestone) => (
            <li key={milestone.id} className="flex items-center gap-2 text-xs">
              <span className="size-2 shrink-0 rotate-45 bg-foreground" aria-hidden="true" />
              <span className="truncate">{milestone.title}</span>
              <span className="ml-auto text-muted-foreground">{milestone.date}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function CalendarItem({ doc, item }: { doc: RoadmapDocument; item: RoadmapItem }) {
  const lane = laneOf(doc, item.lane)
  return (
    <li
      className="flex items-center gap-2 rounded-md border px-2 py-1 text-xs"
      title={`${item.start} → ${item.end}`}
    >
      <span
        className={cn('size-2 shrink-0 rounded-full', LANE_STYLE[lane?.color ?? 'indigo'].dot)}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate">{item.title}</span>
      <StatusChip status={item.status} />
    </li>
  )
}

/* ---------- Mind map roadmap: root, lane branches, item leaves ---------- */

export function MindMapRoadmapView({ doc }: { doc: RoadmapDocument }) {
  const { t } = useTranslation()
  const unassigned = doc.milestones.filter((milestone) => !milestone.lane)
  const progress = weightedProgress(doc.items)

  return (
    <div className="flex min-w-max items-start gap-8 p-2">
      <div className="flex w-56 shrink-0 flex-col gap-2 rounded-2xl border-2 border-primary/60 bg-card p-4 shadow-sm">
        <h3 className="text-base font-semibold">{doc.title}</h3>
        {doc.description ? (
          <p className="text-xs text-muted-foreground">{doc.description}</p>
        ) : null}
        <span className="mt-1 text-xs text-muted-foreground">
          {t('roadmap.itemCount', { count: doc.items.length })} · {progress}%
        </span>
        <ProgressBar value={progress} />
      </div>

      <div className="relative flex flex-col gap-4 pl-6">
        <span className="absolute bottom-3 left-0 top-3 w-px bg-border" aria-hidden="true" />
        {doc.lanes.map((lane) => {
          const items = doc.items.filter((item) => item.lane === lane.id)
          const milestones = doc.milestones.filter((milestone) => milestone.lane === lane.id)
          const style = LANE_STYLE[lane.color]
          return (
            <div key={lane.id} className="relative flex items-start gap-4">
              <span className="absolute left-[-24px] top-5 h-px w-6 bg-border" aria-hidden="true" />
              <div
                className={cn(
                  'w-52 shrink-0 rounded-full px-4 py-2 text-sm font-medium',
                  style.soft,
                  style.text,
                )}
              >
                {lane.title}
                <span className="ml-2 text-xs opacity-70">{items.length}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {items.map((item) => (
                  <MindMapCard key={item.id} item={item} accent={style.accent} />
                ))}
                {milestones.map((milestone) => (
                  <span
                    key={milestone.id}
                    className="flex items-center gap-1.5 self-center rounded-full border px-2.5 py-1 text-xs"
                  >
                    <span className="size-2 rotate-45 bg-foreground" aria-hidden="true" />
                    {milestone.title} · {milestone.date}
                  </span>
                ))}
                {items.length === 0 && milestones.length === 0 ? (
                  <span className="self-center text-xs text-muted-foreground">
                    {t('roadmap.noItems')}
                  </span>
                ) : null}
              </div>
            </div>
          )
        })}
        {unassigned.length > 0 ? (
          <div className="relative flex items-start gap-4">
            <span className="absolute left-[-24px] top-5 h-px w-6 bg-border" aria-hidden="true" />
            <div className="w-52 shrink-0 rounded-full bg-muted px-4 py-2 text-sm font-medium">
              {t('roadmap.milestones')}
            </div>
            <div className="flex flex-wrap gap-2">
              {unassigned.map((milestone) => (
                <span
                  key={milestone.id}
                  className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
                >
                  <span className="size-2 rotate-45 bg-foreground" aria-hidden="true" />
                  {milestone.title} · {milestone.date}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function MindMapCard({ item, accent }: { item: RoadmapItem; accent: string }) {
  return (
    <div className={cn('w-60 rounded-lg border border-l-4 bg-card p-2.5 shadow-sm', accent)}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium leading-snug">{item.title}</span>
        <StatusChip status={item.status} />
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground">
        {item.start} → {item.end}
        {item.priority ? ` · ${item.priority}` : ''}
      </div>
      <ProgressBar value={item.progress} className="mt-2" />
    </div>
  )
}

/* ---------- Dispatch ---------- */

export function RoadmapBody({ doc, view }: { doc: RoadmapDocument; view: RoadmapView }) {
  if (doc.items.length === 0) {
    return <EmptyRoadmap />
  }
  switch (view) {
    case 'timeline':
      return <TimelineView doc={doc} />
    case 'gantt':
      return <GanttView doc={doc} />
    case 'calendar':
      return <CalendarView doc={doc} />
    case 'mindmap':
      return <MindMapRoadmapView doc={doc} />
  }
}

function EmptyRoadmap() {
  const { t } = useTranslation()
  return <p className="p-6 text-center text-sm text-muted-foreground">{t('roadmap.empty')}</p>
}
