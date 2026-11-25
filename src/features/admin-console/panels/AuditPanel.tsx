import { useQuery } from '@tanstack/react-query'

import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'

type AuditRow = {
  id: string
  action: string
  outcome: string
  occurred_at: string
  actor_id?: string | null
}

type Page<T> = { data: T[] }

export function AuditPanel() {
  const admin = useAdminRequest()
  const query = useQuery({
    queryKey: ['admin', 'audit'],
    queryFn: () => admin<Page<AuditRow>>('/audit?limit=50&sort=-occurred_at'),
  })

  if (query.isLoading) return <AppLoadingSkeleton variant="settings" label="Audit" />
  if (query.isError) {
    return <p className="text-sm text-destructive">{(query.error as Error).message}</p>
  }

  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b text-xs text-muted-foreground">
          <th className="py-2 pr-2">When</th>
          <th className="py-2 pr-2">Action</th>
          <th className="py-2">Outcome</th>
        </tr>
      </thead>
      <tbody>
        {(query.data?.data ?? []).map((row) => (
          <tr key={row.id} className="border-b border-border/40">
            <td className="py-2 pr-2 text-xs">{row.occurred_at}</td>
            <td className="py-2 pr-2 font-mono text-xs">{row.action}</td>
            <td className="py-2">{row.outcome}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}