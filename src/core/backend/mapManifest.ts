import type { AvailabilityManifest, AvailabilityModule } from '@/core/registry/availability'

import { capabilityManifestSchema, type CapabilityManifestWire } from './manifestSchema'

function parseExpiresAt(iso: string): number {
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : 0
}

function mapModule(entry: CapabilityManifestWire['modules'][string]): AvailabilityModule {
  return {
    enabled: entry.enabled,
    capabilities: entry.capabilities,
    features: entry.features,
  }
}

export function mapCapabilityManifest(wire: unknown): AvailabilityManifest | null {
  const parsed = capabilityManifestSchema.safeParse(wire)
  if (!parsed.success) return null
  const payload = parsed.data
  const modules: Record<string, AvailabilityModule> = {}
  for (const [key, entry] of Object.entries(payload.modules)) {
    modules[key] = mapModule(entry)
  }
  return {
    serverVersion: payload.server_version,
    expiresAt: parseExpiresAt(payload.expires_at),
    modules,
  }
}

export function mapManifestFromUnknown(wire: unknown): AvailabilityManifest | null {
  return mapCapabilityManifest(wire)
}

export function parseCapabilityManifest(value: unknown): CapabilityManifestWire | null {
  const parsed = capabilityManifestSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}