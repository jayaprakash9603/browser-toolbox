import { useQuery } from '@tanstack/react-query'

import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'

type UserRow = {
  id: string
  email: string
  status: string
  verified: boolean
  roles: string[]
}

type Page<T> = { data: T[]; page?: { next_cursor?: string | null; has_more?: boolean } }

export function UsersPanel() {
  const admin = useAdminRequest()
  const query = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => admin<Page<UserRow>>('/users?limit=50&sort=-created_at'),
  })

  if (query.isLoading) return <AppLoadingSkeleton variant="settings" label="Users" />
  if (query.isError) {
    return <p className="text-sm text-destructive">{(query.error as Error).message}</p>
  }
  const rows = query.data?.data ?? []

  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b text-xs text-muted-foreground">
          <th className="py-2 pr-2 font-medium">Email</th>
          <th className="py-2 pr-2 font-medium">Status</th>
          <th className="py-2 font-medium">Roles</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-border/40">
            <td className="py-2 pr-2">{row.email}</td>
            <td className="py-2 pr-2">{row.status}</td>
            <td className="py-2">{row.roles.join(', ')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}