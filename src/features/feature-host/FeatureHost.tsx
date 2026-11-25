import type { ReactNode } from 'react'

import { isFeatureEnabled } from '@/core/registry/availability'
import { useBackend } from '@/features/backend/hooks'

export function FeatureHost({
  featureKey,
  children,
  fallback = null,
}: {
  featureKey: string
  children: ReactNode
  fallback?: ReactNode
}) {
  const enabled = useFeature(featureKey)
  if (!enabled) return fallback
  return children
}

export function useFeature(featureKey: string): boolean {
  const { availability } = useBackend()
  return isFeatureEnabled(availability, Date.now(), featureKey)
}