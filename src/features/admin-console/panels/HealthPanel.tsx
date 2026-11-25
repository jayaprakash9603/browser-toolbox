import { useQuery } from '@tanstack/react-query'

import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'

type Health = {
  status: string
  database: string
  platform: Record<string, number>
  modules: Record<string, { status: string; detail?: string }>
}

export function HealthPanel() {
  const admin = useAdminRequest()
  const query = useQuery({
    queryKey: ['admin', 'health'],
    queryFn: () => admin<Health>('/health'),
    refetchInterval: 30_000,
  })

  if (query.isLoading) return <AppLoadingSkeleton variant="settings" label="Health" />
  if (query.isError) {
    return <p className="text-sm text-destructive">{(query.error as Error).message}</p>
  }
  const data = query.data
  if (!data) return null

  return (
    <div className="space-y-4">
      <div className="flex gap-4 text-sm">
        <span>
          Overall: <strong>{data.status}</strong>
        </span>
        <span>
          Database: <strong>{data.database}</strong>
        </span>
      </div>
      <ul className="divide-y rounded-lg border text-sm">
        {Object.entries(data.modules ?? {}).map(([id, entry]) => (
          <li key={id} className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="font-medium">{id}</span>
            <span className="text-muted-foreground">{entry.status}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}