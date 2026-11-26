import { useQuery } from '@tanstack/react-query'

import { type ApplicationEventRow, type ApplicationRow, type InterviewRow, useJaRequest } from '../api'

export type DashboardOverview = {
  period: string
  kpis: {
    applications_total: number
    applications_this_month?: number
    applications_active: number
    confirmed_applications?: number
    interviews_scheduled: number
    response_rate: number | null
    offers: number
    rejections?: number
    pending_responses?: number
  }
  by_status?: Record<string, number>
  by_portal?: Record<string, number>
  recent_applications?: ApplicationRow[]
  recent_events?: ApplicationEventRow[]
  upcoming_interviews?: InterviewRow[]
  pending_assessments?: ApplicationRow[]
  pending_reviews?: number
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
