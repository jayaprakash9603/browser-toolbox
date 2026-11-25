import type { ReactNode } from 'react'

import { FeatureHost } from '@/features/feature-host/FeatureHost'

export function FeatureSlot({
  featureKey,
  children,
  unavailable,
}: {
  featureKey: string
  children: ReactNode
  unavailable?: ReactNode
}) {
  return (
    <FeatureHost featureKey={featureKey} fallback={unavailable ?? null}>
      {children}
    </FeatureHost>
  )
}