import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts'

import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/components/ui/chart'

import { useDashboardOverview } from './api'

const chartConfig = {
  applications: { label: 'Applications', color: 'hsl(var(--chart-1))' },
} satisfies ChartConfig

export function DashboardPanel() {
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
  const chartData =
    data.series.length > 0
      ? [...data.series].reverse().map((row) => ({
          day: row.day.slice(5),
          applications: Number(row.applications ?? 0),
        }))
      : [{ day: '—', applications: kpis.applications_total }]

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Applications" value={kpis.applications_total} />
        <KpiCard label="Active pipeline" value={kpis.applications_active} />
        <KpiCard label="Interviews" value={kpis.interviews_scheduled} />
        <KpiCard label="Offers" value={kpis.offers} />
      </div>

      <section className="rounded-lg border border-border/60 p-3">
        <h2 className="mb-2 text-sm font-semibold">Activity ({data.period})</h2>
        {data.placeholders ? (
          <p className="text-xs text-muted-foreground">
            Daily stats roll up overnight. Totals above reflect your live pipeline.
          </p>
        ) : null}
        <ChartContainer config={chartConfig} className="aspect-[2.2/1] w-full min-h-[200px]">
          <BarChart data={chartData}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={10} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="applications" fill="var(--color-applications)" radius={4} />
          </BarChart>
        </ChartContainer>
      </section>
    </div>
  )
}

function KpiCard({ label, value }: { label: string; value: number }) {
  return (
    <article className="rounded-lg border border-border/50 bg-card/50 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
    </article>
  )
}