/**
 * Feature flags for staged capture. Defaults are off: the field detector is unverified
 * against live application forms (see docs/field-detector-live-checks.md). Turn a flag on only
 * after its live checks pass.
 */
export const FEATURE_FLAGS = {
  /** Send field definitions (never values) with stage events. */
  fieldInventory: false,
  /** Send stage events (STAGE_STARTED and friends) at all. */
  stageCapture: false,
} as const

export type FeatureFlag = keyof typeof FEATURE_FLAGS
