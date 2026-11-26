import {
  ActivityIcon,
  AwardIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  ClipboardCheckIcon,
  ClockIcon,
  FileSpreadsheetIcon,
  TrendingUpIcon,
  XCircleIcon,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts'

import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Badge } from '@/shared/components/ui/badge'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/components/ui/chart'

import {
  formatStatusLabel,
  KANBAN_COLUMN_META,
  KANBAN_COLUMNS,
  kanbanColumnForStatus,
} from '../statusColumns'
import { JaSectionHeader } from '../layout/JaSectionHeader'
import { useDashboardOverview } from './api'

const chartConfig = {
  applications: { label: 'Applications', color: 'hsl(var(--chart-1))' },
  interviews: { label: 'Interviews', color: 'hsl(var(--chart-2))' },
} satisfies ChartConfig

export function DashboardPanel({ onSelectApplication }: { onSelectApplication?: (id: string) => void }) {
  const overview = useDashboardOverview()

  if (overview.isLoading) {
    return <AppLoadingSkeleton variant="tool" label="Dashboard" />
  }

  const data = overview.data
  if (!data) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Connect the backend with Job Assistant enabled to load insights.
      </p>
    )
  }

  const { kpis } = data
  const byStatus = data.by_status ?? {}
  const byPortal = Object.entries(data.by_portal ?? {}).sort((a, b) => b[1] - a[1])
  const maxStage = Math.max(1, ...KANBAN_COLUMNS.map((c) => Number(byStatus[c] ?? 0)))

  const chartData =
    data.series.length > 0
      ? [...data.series].reverse().map((row) => ({
          day: row.day.slice(5),
          applications: Number(row.applications ?? 0),
          interviews: Number(row.interviews ?? 0),
        }))
      : [{ day: 'Now', applications: kpis.applications_total, interviews: kpis.interviews_scheduled }]

  return (
    <div className="flex flex-col gap-4 p-4 md:p-5">
      <JaSectionHeader
        title="Insights"
        description="Funnel, response and outcome metrics across the applications you track."
      />
      {/* 7 KPI Cards */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        <KpiCard
          label="Total Applied"
          value={kpis.applications_total}
          icon={<FileSpreadsheetIcon className="size-3.5 text-primary" />}
        />
        <KpiCard
          label="This Month"
          value={kpis.applications_this_month ?? 0}
          icon={<TrendingUpIcon className="size-3.5 text-blue-500" />}
        />
        <KpiCard
          label="Confirmed"
          value={kpis.confirmed_applications ?? 0}
          icon={<CheckCircle2Icon className="size-3.5 text-emerald-500" />}
        />
        <KpiCard
          label="Interviews"
          value={kpis.interviews_scheduled}
          icon={<CalendarClockIcon className="size-3.5 text-indigo-500" />}
        />
        <KpiCard
          label="Offers"
          value={kpis.offers}
          icon={<AwardIcon className="size-3.5 text-green-500" />}
        />
        <KpiCard
          label="Rejections"
          value={kpis.rejections ?? 0}
          icon={<XCircleIcon className="size-3.5 text-rose-500" />}
        />
        <KpiCard
          label="Pending Reply"
          value={kpis.pending_responses ?? 0}
          sub={kpis.response_rate != null ? `${kpis.response_rate}% reply rate` : undefined}
          icon={<ClockIcon className="size-3.5 text-amber-500" />}
        />
      </div>

      {/* Pipeline Funnel + Portal Breakdown */}
      <div className="grid gap-3 md:grid-cols-2">
        <section className="rounded-lg border border-border/60 bg-card/40 p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pipeline Stage Funnel
            </h2>
            {kpis.response_rate != null ? (
              <Badge variant="secondary" className="text-xs">
                {kpis.response_rate}% response rate
              </Badge>
            ) : null}
          </div>
          <div className="space-y-1.5">
            {KANBAN_COLUMNS.map((stage) => {
              const count = Number(byStatus[stage] ?? 0)
              const meta = KANBAN_COLUMN_META[stage]
              const widthPct = Math.round((count / maxStage) * 100)
              return (
                <div key={stage} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 truncate text-xs text-muted-foreground">
                    {meta.label}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-all ${meta.dotClass}`}
                      style={{ width: `${count > 0 ? Math.max(6, widthPct) : 0}%` }}
                    />
                  </div>
                  <span className="w-7 text-right font-medium tabular-nums text-foreground">
                    {count}
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        <section className="rounded-lg border border-border/60 bg-card/40 p-3">
          <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Applications by Portal
          </h2>
          {byPortal.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">
              Portal breakdown appears as soon as applications are captured.
            </p>
          ) : (
            <div className="space-y-2">
              {byPortal.slice(0, 8).map(([portal, count]) => {
                const maxPortal = byPortal[0][1] || 1
                const widthPct = Math.round((count / maxPortal) * 100)
                return (
                  <div key={portal} className="flex items-center gap-2">
                    <span className="w-28 shrink-0 truncate text-xs font-medium text-foreground/90">
                      {portal}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary/80"
                        style={{ width: `${Math.max(6, widthPct)}%` }}
                      />
                    </div>
                    <span className="w-7 text-right font-medium tabular-nums text-foreground">
                      {count}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Daily Trend Chart */}
      <section className="rounded-lg border border-border/60 bg-card/40 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Daily Application Trend ({data.period})
          </h2>
          {data.placeholders ? (
            <span className="text-xs text-muted-foreground">
              Rolls up nightly; live totals shown above
            </span>
          ) : null}
        </div>
        <ChartContainer config={chartConfig} className="aspect-[2.6/1] min-h-[160px] w-full">
          <BarChart data={chartData}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={10} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="applications" fill="var(--color-applications)" radius={4} />
            <Bar dataKey="interviews" fill="var(--color-interviews)" radius={4} />
          </BarChart>
        </ChartContainer>
      </section>

      {/* Live Operational Lists */}
      <div className="grid gap-3 md:grid-cols-2">
        {/* Upcoming Interviews & Pending Assessments */}
        <section className="space-y-3 rounded-lg border border-border/60 bg-card/40 p-3">
          <div>
            <h2 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <CalendarClockIcon className="size-3.5 text-indigo-500" />
              Upcoming Interviews ({data.upcoming_interviews?.length ?? 0})
            </h2>
            {(data.upcoming_interviews?.length ?? 0) === 0 ? (
              <p className="text-muted-foreground">No upcoming interviews scheduled.</p>
            ) : (
              <ul className="space-y-1.5">
                {data.upcoming_interviews?.slice(0, 5).map((iv) => (
                  <li
                    key={iv.id}
                    className="flex items-center justify-between gap-2 rounded border border-border/50 bg-background/70 px-2 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium capitalize text-foreground">{iv.kind}</p>
                      {iv.prep_notes ? (
                        <p className="truncate text-xs text-muted-foreground">{iv.prep_notes}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {iv.scheduled_at ? new Date(iv.scheduled_at).toLocaleDateString() : 'TBD'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {(data.pending_assessments?.length ?? 0) > 0 ? (
            <div className="border-t pt-2.5">
              <h2 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <ClipboardCheckIcon className="size-3.5 text-amber-500" />
                Pending Assessments ({data.pending_assessments?.length ?? 0})
              </h2>
              <ul className="space-y-1">
                {data.pending_assessments?.slice(0, 5).map((app) => (
                  <li key={app.id}>
                    <button
                      type="button"
                      onClick={() => onSelectApplication?.(app.id)}
                      className="flex w-full items-center justify-between rounded px-2 py-1 text-left hover:bg-muted/60"
                    >
                      <span className="truncate font-medium text-foreground">
                        {app.company_name ? `${app.company_name} — ` : ''}
                        {app.title ?? 'Untitled'}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        Assessment
                      </Badge>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        {/* Recent Applications & Activity */}
        <section className="space-y-2.5 rounded-lg border border-border/60 bg-card/40 p-3">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <ActivityIcon className="size-3.5 text-primary" />
            Recent Applications
          </h2>
          {(data.recent_applications?.length ?? 0) === 0 ? (
            <p className="text-muted-foreground">No recent applications yet.</p>
          ) : (
            <ul className="divide-y divide-border/40">
              {data.recent_applications?.slice(0, 6).map((app) => {
                const colMeta = KANBAN_COLUMN_META[kanbanColumnForStatus(app.status)]
                return (
                  <li key={app.id}>
                    <button
                      type="button"
                      onClick={() => onSelectApplication?.(app.id)}
                      className="flex w-full items-center justify-between gap-2 py-1.5 text-left hover:text-primary"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {app.title ?? 'Untitled role'}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {app.company_name || 'Unknown'} · {app.portal_name || 'Direct'}
                        </p>
                      </div>
                      <Badge variant="outline" className={`shrink-0 text-xs ${colMeta.badgeClass}`}>
                        {formatStatusLabel(app.status)}
                      </Badge>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

function KpiCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string
  value: number
  sub?: string
  icon?: React.ReactNode
}) {
  return (
    <article className="rounded-lg border border-border/60 bg-card/60 p-2.5">
      <div className="flex items-center justify-between gap-1">
        <p className="truncate text-xs text-muted-foreground">{label}</p>
        {icon}
      </div>
      <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{value}</p>
      {sub ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p> : null}
    </article>
  )
}
