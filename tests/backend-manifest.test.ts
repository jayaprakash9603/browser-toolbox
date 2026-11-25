import { describe, expect, it } from 'vitest'

import { mapManifest, parseCapabilityManifest } from '@/core/backend'

describe('mapManifest', () => {
  it('maps snake_case wire manifest to camelCase availability', () => {
    const wire = parseCapabilityManifest({
      schema_version: 1,
      server_version: '0.4.2',
      config_version: 7,
      issued_at: '2026-01-01T00:00:00Z',
      expires_at: '2026-01-01T00:05:00Z',
      modules: {
        job_assistant: {
          enabled: true,
          version: '1',
          features: { kanban: true },
          capabilities: ['applications'],
        },
      },
    })
    expect(wire).not.toBeNull()
    const manifest = wire ? mapManifest(wire) : null
    expect(manifest).toEqual({
      serverVersion: '0.4.2',
      expiresAt: Date.parse('2026-01-01T00:05:00Z'),
      modules: {
        job_assistant: {
          enabled: true,
          capabilities: ['applications'],
          features: { kanban: true },
        },
      },
    })
  })

  it('rejects invalid manifests', () => {
    expect(parseCapabilityManifest({ server_version: '1' })).toBeNull()
  })
})