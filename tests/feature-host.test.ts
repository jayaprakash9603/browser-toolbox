import { describe, expect, it } from 'vitest'

import { isFeatureEnabled, type AvailabilityContext } from '@/core/registry/availability'

const context = (overrides: Partial<AvailabilityContext> = {}): AvailabilityContext => ({
  connection: 'authenticated',
  manifest: {
    serverVersion: '1',
    expiresAt: Date.now() + 60_000,
    modules: {
      job_assistant: {
        enabled: true,
        capabilities: ['applications'],
        features: { kanban: true, dashboard: false },
      },
    },
  },
  session: { verified: true },
  disabledModules: new Set(),
  ...overrides,
})

const NOW = Date.now()

describe('FeatureHost capability gates', () => {
  it('exposes enabled manifest features consistently', () => {
    expect(isFeatureEnabled(context(), NOW, 'job_assistant.kanban')).toBe(true)
    expect(isFeatureEnabled(context(), NOW, 'job_assistant.dashboard')).toBe(false)
    expect(isFeatureEnabled(context({ connection: 'degraded' }), NOW, 'job_assistant.kanban')).toBe(
      false,
    )
  })
})