/**
 * Phase 10 — privacy controls (Module 23) for page monitoring and retention.
 *
 * Pure functions over the existing DetectionSettings and stored browser events.
 * Email-tracking switch and field encryption are not in this module (see the plan doc).
 */
import type { DetectionSettings } from './types'

/** Default retention for stored browser events, in days. */
export const DEFAULT_EVENT_RETENTION_DAYS = 30
export const MAX_EVENT_RETENTION_DAYS = 365

function hostFromUrl(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
}

/**
 * Monitoring is allowed only when the master switch is on and the host is not blocked.
 * A blocked domain also blocks its subdomains (`example.com` blocks `jobs.example.com`).
 */
export function isMonitoringAllowed(settings: Pick<DetectionSettings, 'enabled' | 'blockedDomains'>, url: string): boolean {
  if (!settings.enabled) return false
  const host = hostFromUrl(url)
  if (!host) return false
  return !settings.blockedDomains.some((raw) => {
    const blocked = raw.trim().toLowerCase().replace(/^\*\./, '')
    return blocked.length > 0 && (host === blocked || host.endsWith(`.${blocked}`))
  })
}

export function clampRetentionDays(days: number | null | undefined): number {
  if (typeof days !== 'number' || !Number.isFinite(days)) return DEFAULT_EVENT_RETENTION_DAYS
  return Math.min(MAX_EVENT_RETENTION_DAYS, Math.max(1, Math.floor(days)))
}

export interface StoredEventLike {
  createdAt: number
}

/** Drops browser events older than the retention window. Returns a new array. */
export function pruneBrowserEvents<T extends StoredEventLike>(events: readonly T[], retentionDays: number, now: number): T[] {
  const cutoff = now - clampRetentionDays(retentionDays) * 24 * 60 * 60 * 1000
  return events.filter((event) => event.createdAt >= cutoff)
}
