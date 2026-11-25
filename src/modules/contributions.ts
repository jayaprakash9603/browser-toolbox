import type { FeatureContribution } from '@/core/features/contribution'

const discovered = import.meta.glob<FeatureContribution>(
  ['/src/features/*/contribution.ts', '/src/tools/*/*/contribution.ts'],
  { eager: true, import: 'default' },
)

/** Backend feature contributions, in a stable order. Empty until a feature folder ships one. */
export const FEATURE_CONTRIBUTIONS: readonly FeatureContribution[] = Object.keys(discovered)
  .sort()
  .map((path) => discovered[path])
