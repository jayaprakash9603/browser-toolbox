import { describe, expect, it } from 'vitest'

import { mapCapabilityManifest } from '@/core/backend/mapManifest'

describe('mapCapabilityManifest', () => {
  it('maps snake_case manifest into availability shape', () => {
    const manifest = mapCapabilityManifest({
      schema_version: 1,
      server_version: '0.1.0',
      config_version: 3,
      issued_at: '2025-01-01T00:00:00Z',
      expires_at: '2025-01-01T01:00:00Z',
      modules: {
        job_assistant: {
          enabled: true,
          version: '0.1.0',
          features: { kanban: true },
          capabilities: ['applications'],
          public: [],
        },
      },
    })
    expect(manifest?.serverVersion).toBe('0.1.0')
    expect(manifest?.expiresAt).toBe(Date.parse('2025-01-01T01:00:00Z'))
    expect(manifest?.modules.job_assistant.features.kanban).toBe(true)
  })
})