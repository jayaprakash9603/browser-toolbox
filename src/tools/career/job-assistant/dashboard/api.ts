import { useQuery } from '@tanstack/react-query'

import { useJaRequest } from '../api'

export type DashboardOverview = {
  period: string
  kpis: {
    applications_total: number
    applications_active: number
    interviews_scheduled: number
    response_rate: number | null
    offers: number
  }
  series: Array<{ day: string; applications?: number; interviews?: number }>
  placeholders: boolean
}

export function useDashboardOverview() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'dashboard', 'overview'],
    queryFn: () => ja<DashboardOverview>('/dashboard/overview'),
  })
}