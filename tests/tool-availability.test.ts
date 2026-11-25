import { WrenchIcon } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'

import { defineFeature } from '@/core/features/contribution'
import {
  UNAVAILABLE_CONTEXT,
  compareVersions,
  isFeatureEnabled,
  resolveToolAvailability,
  type AvailabilityContext,
  type AvailabilityManifest,
  type ToolRequirements,
} from '@/core/registry/availability'
import { toolRegistry } from '@/core/registry'
import type { ToolDefinition } from '@/core/registry'

const NOW = 1_800_000_000_000

function manifest(overrides: Partial<AvailabilityManifest> = {}): AvailabilityManifest {
  return {
    serverVersion: '1.4.0',
    expiresAt: NOW + 60_000,
    modules: {
      job_assistant: {
        enabled: true,
        capabilities: ['applications', 'profiles'],
        features: { kanban: true, dashboard: false },
      },
      admin_console: { enabled: false, capabilities: [], features: {} },
    },
    ...overrides,
  }
}

function context(overrides: Partial<AvailabilityContext> = {}): AvailabilityContext {
  return {
    connection: 'connected_unauthenticated',
    manifest: manifest(),
    session: null,
    disabledModules: new Set(),
    ...overrides,
  }
}

const JOB_ASSISTANT: ToolRequirements = { backend: true, auth: 'optional', featureFlag: 'job_assistant' }

describe('resolveToolAvailability', () => {
  it('leaves tools without backend requirements alone', () => {
    expect(resolveToolAvailability(undefined, UNAVAILABLE_CONTEXT, NOW)).toEqual({ status: 'available' })
    expect(resolveToolAvailability({ auth: 'optional' }, UNAVAILABLE_CONTEXT, NOW)).toEqual({
      status: 'available',
    })
  })

  it.each(['unconfigured', 'connecting', 'degraded'] as const)(
    'hides backend tools while the connection is %s',
    (connection) => {
      expect(resolveToolAvailability(JOB_ASSISTANT, context({ connection }), NOW)).toEqual({
        status: 'hidden',
        reason: 'no_backend',
      })
    },
  )

  it('fails closed on a missing or expired manifest', () => {
    expect(resolveToolAvailability(JOB_ASSISTANT, context({ manifest: null }), NOW)).toMatchObject({
      reason: 'manifest_missing',
    })
    expect(
      resolveToolAvailability(JOB_ASSISTANT, context({ manifest: manifest({ expiresAt: NOW }) }), NOW),
    ).toMatchObject({ reason: 'manifest_expired' })
  })

  it('needs the module enabled by the server and not switched off by the user', () => {
    expect(resolveToolAvailability(JOB_ASSISTANT, context(), NOW)).toEqual({ status: 'available' })
    expect(
      resolveToolAvailability({ backend: true, featureFlag: 'admin_console' }, context(), NOW),
    ).toMatchObject({ reason: 'module_disabled' })
    expect(
      resolveToolAvailability({ backend: true, featureFlag: 'unknown_module' }, context(), NOW),
    ).toMatchObject({ reason: 'module_disabled' })
    expect(
      resolveToolAvailability({ backend: true, featureFlag: 'constructor' }, context(), NOW),
    ).toMatchObject({ reason: 'module_disabled' })
    expect(
      resolveToolAvailability(
        JOB_ASSISTANT,
        context({ disabledModules: new Set(['job_assistant']) }),
        NOW,
      ),
    ).toMatchObject({ reason: 'user_disabled' })
  })

  it('checks dotted feature flags, capabilities and the server version', () => {
    expect(
      resolveToolAvailability({ featureFlag: 'job_assistant.kanban' }, context(), NOW).status,
    ).toBe('available')
    expect(
      resolveToolAvailability({ featureFlag: 'job_assistant.dashboard' }, context(), NOW),
    ).toMatchObject({ reason: 'feature_disabled' })
    expect(
      resolveToolAvailability({ capability: 'job_assistant.applications' }, context(), NOW).status,
    ).toBe('available')
    expect(
      resolveToolAvailability({ capability: 'job_assistant.email' }, context(), NOW),
    ).toMatchObject({ reason: 'capability_missing' })
    expect(
      resolveToolAvailability({ ...JOB_ASSISTANT, minServerVersion: '2.0.0' }, context(), NOW),
    ).toMatchObject({ reason: 'server_too_old' })
  })

  it('locks instead of hiding when only sign-in is missing', () => {
    const requires: ToolRequirements = { backend: true, auth: 'authenticated', featureFlag: 'job_assistant' }
    expect(resolveToolAvailability(requires, context(), NOW)).toEqual({
      status: 'locked',
      reason: 'auth_required',
    })
    expect(
      resolveToolAvailability(
        requires,
        context({ connection: 'authenticated', session: { verified: false } }),
        NOW,
      ),
    ).toEqual({ status: 'available' })
    expect(
      resolveToolAvailability(
        { ...requires, auth: 'verified_account' },
        context({ connection: 'authenticated', session: { verified: false } }),
        NOW,
      ),
    ).toEqual({ status: 'locked', reason: 'verification_required' })
  })

  it('reports feature switches for FeatureHost with the same rules', () => {
    expect(isFeatureEnabled(context(), NOW, 'job_assistant.kanban')).toBe(true)
    expect(isFeatureEnabled(context(), NOW, 'job_assistant.dashboard')).toBe(false)
    expect(isFeatureEnabled(context({ connection: 'degraded' }), NOW, 'job_assistant.kanban')).toBe(false)
  })

  it('compares versions and treats garbage as older', () => {
    expect(compareVersions('1.10.0', '1.9.3')).toBeGreaterThan(0)
    expect(compareVersions('v2.0', '2.0.0')).toBe(0)
    expect(compareVersions('nightly', '0.0.1')).toBeLessThan(0)
  })
})

describe('availability-aware tool registry', () => {
  const gated: ToolDefinition = {
    id: 'career.test-gated',
    name: 'Gated Test Tool',
    description: 'Only visible with a backend',
    category: 'productivity',
    icon: WrenchIcon,
    keywords: ['gatedprobe'],
    route: '/tools/career/test-gated',
    capabilities: ['SIDE_PANEL'],
    requires: JOB_ASSISTANT,
    loader: async () => ({ default: () => null }),
  }
  toolRegistry.register(gated)

  it('hides gated tools from every read until the backend advertises them', () => {
    toolRegistry.setAvailabilityContext(UNAVAILABLE_CONTEXT)
    expect(toolRegistry.get(gated.id)).toBeUndefined()
    expect(toolRegistry.getAll().some((tool) => tool.id === gated.id)).toBe(false)
    expect(toolRegistry.getByCategory('productivity').some((tool) => tool.id === gated.id)).toBe(false)
    expect(toolRegistry.search('gatedprobe')).toEqual([])
    expect(toolRegistry.getRegistered(gated.id)).toBe(gated)
    expect(toolRegistry.availability(gated.id)).toEqual({ status: 'hidden', reason: 'no_backend' })
  })

  it('shows them when available, notifies subscribers and hides again on expiry', () => {
    const listener = vi.fn()
    const unsubscribe = toolRegistry.subscribe(listener)
    const revision = toolRegistry.getRevision()
    toolRegistry.setClock(() => NOW)
    toolRegistry.setAvailabilityContext(context())

    expect(listener).toHaveBeenCalled()
    expect(toolRegistry.getRevision()).toBeGreaterThan(revision)
    expect(toolRegistry.get(gated.id)).toBe(gated)
    expect(toolRegistry.search('gatedprobe').map((tool) => tool.id)).toEqual([gated.id])

    toolRegistry.setClock(() => NOW + 120_000)
    expect(toolRegistry.get(gated.id)).toBeUndefined()

    unsubscribe()
    toolRegistry.setClock(() => Date.now())
    toolRegistry.setAvailabilityContext(UNAVAILABLE_CONTEXT)
  })
})

describe('defineFeature', () => {
  const tool: ToolDefinition = {
    id: 'career.feature-probe',
    name: 'Probe',
    description: 'Probe',
    category: 'productivity',
    icon: WrenchIcon,
    keywords: [],
    route: '/tools/career/feature-probe',
    capabilities: ['SIDE_PANEL'],
    loader: async () => ({ default: () => null }),
  }

  it('gates every tool with the feature requirements', () => {
    const feature = defineFeature({ id: 'probe_feature', version: '1', requires: JOB_ASSISTANT, tools: [tool] })
    expect(feature.tools?.[0].requires).toEqual(JOB_ASSISTANT)
  })

  it('rejects contributions that could start visible without a backend', () => {
    expect(() => defineFeature({ id: 'probe_feature', version: '1', requires: {} })).toThrow(
      /backend requirements/,
    )
    expect(() => defineFeature({ id: 'Bad-Id', version: '1', requires: JOB_ASSISTANT })).toThrow(
      /snake_case/,
    )
  })
})
