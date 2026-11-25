import { needsBackend, type ToolRequirements } from '@/core/registry/availability'
import type { ToolDefinition } from '@/core/registry/types'

/**
 * A backend-dependent feature as local, typed data. Contributions are discovered from
 * `src/features/<id>/contribution.ts` and `src/tools/<category>/<tool>/contribution.ts`, so a
 * feature is removed by deleting its folder. The backend can only switch these known pieces on or
 * off through the capability manifest; it never supplies code or markup.
 */
export interface FeatureContribution {
  /** Module key advertised by the backend, e.g. `job_assistant`. */
  id: string
  version: string
  requires: ToolRequirements
  /** Feature keys inside the module, each gated by `<id>.<feature>` in the manifest. */
  features?: readonly string[]
  tools?: readonly ToolDefinition[]
}

const FEATURE_ID = /^[a-z][a-z0-9_]{1,39}$/

/** Validates a contribution and gates every tool it carries, so nothing in it can start visible. */
export function defineFeature(contribution: FeatureContribution): FeatureContribution {
  if (!FEATURE_ID.test(contribution.id)) {
    throw new Error(`Feature id must be snake_case: ${contribution.id}`)
  }
  if (!needsBackend(contribution.requires)) {
    throw new Error(`Feature ${contribution.id} must declare backend requirements`)
  }
  const tools = (contribution.tools ?? []).map((tool) => {
    const requires = { ...contribution.requires, ...tool.requires }
    if (!needsBackend(requires)) {
      throw new Error(`Tool ${tool.id} in feature ${contribution.id} must stay backend-gated`)
    }
    return { ...tool, requires }
  })
  return { ...contribution, tools }
}
