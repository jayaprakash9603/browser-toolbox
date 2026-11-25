/**
 * Decides whether a tool (or a feature inside one) that depends on the optional backend may be
 * shown. Framework-free and pure: every surface (registry, router, search, command palette,
 * FeatureHost) asks this one function, so a backend tool can never be visible in one place and
 * hidden in another. Everything fails closed.
 */

export const AUTH_REQUIREMENTS = ['optional', 'authenticated', 'verified_account'] as const

export type AuthRequirement = (typeof AUTH_REQUIREMENTS)[number]

export interface ToolRequirements {
  backend?: boolean
  auth?: AuthRequirement
  /** Module key in the capability manifest (`job_assistant`) or `module.feature` (`job_assistant.kanban`). */
  featureFlag?: string
  minServerVersion?: string
  /** Named capability, `module.capability` (`job_assistant.applications`). */
  capability?: string
}

export const BACKEND_CONNECTION_STATUSES = [
  'unconfigured',
  'connecting',
  'connected_unauthenticated',
  'authenticated',
  'degraded',
] as const

export type BackendConnectionStatus = (typeof BACKEND_CONNECTION_STATUSES)[number]

export interface AvailabilityModule {
  enabled: boolean
  capabilities: readonly string[]
  features: Readonly<Record<string, boolean>>
}

export interface AvailabilityManifest {
  serverVersion: string
  /** Epoch milliseconds after which the manifest must not be trusted. */
  expiresAt: number
  modules: Readonly<Record<string, AvailabilityModule>>
}

export interface AvailabilitySession {
  verified: boolean
}

export interface AvailabilityContext {
  connection: BackendConnectionStatus
  manifest: AvailabilityManifest | null
  session: AvailabilitySession | null
  /** Module keys the user switched off locally. Narrows what the server allows, never widens it. */
  disabledModules: ReadonlySet<string>
}

export const UNAVAILABLE_CONTEXT: AvailabilityContext = Object.freeze({
  connection: 'unconfigured',
  manifest: null,
  session: null,
  disabledModules: new Set<string>(),
})

export type HiddenReason =
  | 'no_backend'
  | 'manifest_missing'
  | 'manifest_expired'
  | 'server_too_old'
  | 'user_disabled'
  | 'module_disabled'
  | 'feature_disabled'
  | 'capability_missing'

export type LockedReason = 'auth_required' | 'verification_required'

export type Availability =
  | { status: 'available' }
  | { status: 'locked'; reason: LockedReason }
  | { status: 'hidden'; reason: HiddenReason }

const AVAILABLE: Availability = Object.freeze({ status: 'available' })

function hidden(reason: HiddenReason): Availability {
  return { status: 'hidden', reason }
}

function locked(reason: LockedReason): Availability {
  return { status: 'locked', reason }
}

export function needsBackend(requires: ToolRequirements | undefined): boolean {
  if (!requires) return false
  return (
    requires.backend === true ||
    requires.featureFlag !== undefined ||
    requires.capability !== undefined ||
    requires.minServerVersion !== undefined ||
    requires.auth === 'authenticated' ||
    requires.auth === 'verified_account'
  )
}

function parseVersion(version: string): number[] | null {
  const match = /^v?(\d+)\.(\d+)(?:\.(\d+))?(?:[-+].*)?$/.exec(version.trim())
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)]
}

/** Negative when `a < b`. Unparseable versions compare as older, so they fail closed. */
export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a)
  const right = parseVersion(b)
  if (!left) return -1
  if (!right) return 1
  for (let index = 0; index < 3; index += 1) {
    const diff = left[index] - right[index]
    if (diff !== 0) return diff
  }
  return 0
}

function splitKey(key: string): [module: string, rest: string] {
  const dot = key.indexOf('.')
  return dot === -1 ? [key, ''] : [key.slice(0, dot), key.slice(dot + 1)]
}

function lookupModule(manifest: AvailabilityManifest, key: string): AvailabilityModule | undefined {
  return Object.hasOwn(manifest.modules, key) ? manifest.modules[key] : undefined
}

function isConnected(connection: BackendConnectionStatus): boolean {
  return connection === 'connected_unauthenticated' || connection === 'authenticated'
}

/** The manifest, but only while the backend is connected and the manifest is still fresh. */
function trustedManifest(
  context: AvailabilityContext,
  now: number,
): { manifest: AvailabilityManifest } | { reason: HiddenReason } {
  if (!isConnected(context.connection)) return { reason: 'no_backend' }
  if (!context.manifest) return { reason: 'manifest_missing' }
  if (!(context.manifest.expiresAt > now)) return { reason: 'manifest_expired' }
  return { manifest: context.manifest }
}

function checkModule(
  context: AvailabilityContext,
  manifest: AvailabilityManifest,
  moduleKey: string,
): HiddenReason | null {
  if (context.disabledModules.has(moduleKey)) return 'user_disabled'
  if (lookupModule(manifest, moduleKey)?.enabled !== true) return 'module_disabled'
  return null
}

export function resolveToolAvailability(
  requires: ToolRequirements | undefined,
  context: AvailabilityContext,
  now: number,
): Availability {
  if (!needsBackend(requires) || !requires) return AVAILABLE

  const trusted = trustedManifest(context, now)
  if ('reason' in trusted) return hidden(trusted.reason)
  const { manifest } = trusted

  if (
    requires.minServerVersion !== undefined &&
    compareVersions(manifest.serverVersion, requires.minServerVersion) < 0
  ) {
    return hidden('server_too_old')
  }

  if (requires.featureFlag !== undefined) {
    const [moduleKey, feature] = splitKey(requires.featureFlag)
    const problem = checkModule(context, manifest, moduleKey)
    if (problem) return hidden(problem)
    if (feature && lookupModule(manifest, moduleKey)?.features[feature] !== true) {
      return hidden('feature_disabled')
    }
  }

  if (requires.capability !== undefined) {
    const [moduleKey, capability] = splitKey(requires.capability)
    const problem = checkModule(context, manifest, moduleKey)
    if (problem) return hidden(problem)
    if (!capability || !lookupModule(manifest, moduleKey)?.capabilities.includes(capability)) {
      return hidden('capability_missing')
    }
  }

  if (requires.auth === 'authenticated' || requires.auth === 'verified_account') {
    if (context.connection !== 'authenticated' || !context.session) return locked('auth_required')
    if (requires.auth === 'verified_account' && !context.session.verified) {
      return locked('verification_required')
    }
  }

  return AVAILABLE
}

/** Whether `module.feature` is advertised and enabled. Feature components use this through FeatureHost. */
export function isFeatureEnabled(
  context: AvailabilityContext,
  now: number,
  featureKey: string,
): boolean {
  const [moduleKey, feature] = splitKey(featureKey)
  const trusted = trustedManifest(context, now)
  if ('reason' in trusted) return false
  if (checkModule(context, trusted.manifest, moduleKey)) return false
  if (!feature) return true
  return lookupModule(trusted.manifest, moduleKey)?.features[feature] === true
}

export function isVisible(availability: Availability): boolean {
  return availability.status !== 'hidden'
}
