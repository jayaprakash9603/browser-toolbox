import { useQuery } from '@tanstack/react-query'

import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'

type Overview = {
  server_version: string
  config_version: number
  modules_active: number
  modules_installed: number
  users: Record<string, number>
  platform: Record<string, number>
}

export function OverviewPanel() {
  const admin = useAdminRequest()
  const query = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => admin<Overview>('/overview'),
  })

  if (query.isLoading) return <AppLoadingSkeleton variant="settings" label="Overview" />
  if (query.isError) {
    return <p className="text-sm text-destructive">{(query.error as Error).message}</p>
  }
  const data = query.data
  if (!data) return null

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Stat label="Server" value={data.server_version} />
      <Stat label="Config version" value={String(data.config_version)} />
      <Stat label="Active modules" value={`${data.modules_active} / ${data.modules_installed}`} />
      <Stat label="Users" value={String(data.users?.total ?? data.users?.active ?? '—')} />
      <Stat label="Outbox pending" value={String(data.platform?.outbox_pending ?? 0)} />
      <Stat label="Outbox dead" value={String(data.platform?.outbox_dead ?? 0)} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </div>
  )
}