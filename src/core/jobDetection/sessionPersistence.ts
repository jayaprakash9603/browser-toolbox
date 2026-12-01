import type { ApplicationSessionState } from './types'
import { decideChainLink, type JobIdentityHint } from './sessionChain'

export const CHAIN_SESSION_STORAGE_KEY = 'job_detector_chain_sessions_v1'

export function sessionToHint(session: ApplicationSessionState): JobIdentityHint {
  return {
    jobTitle: session.job.jobTitle,
    companyName: session.job.companyName,
    requisitionId: session.job.requisitionId,
    jobId: session.job.jobId,
    canonicalUrl: session.job.canonicalUrl,
    originalJobUrl: session.job.originalJobUrl,
  }
}

export function shouldReusePersistedSession(
  stored: ApplicationSessionState,
  incoming: JobIdentityHint,
): boolean {
  return decideChainLink(sessionToHint(stored), incoming).action === 'same_session'
}

function hostKey(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url.slice(0, 80)
  }
}

export async function loadPersistedSession(
  incoming: JobIdentityHint,
  pageUrl: string,
): Promise<ApplicationSessionState | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return null
  const stored = await chrome.storage.session.get(CHAIN_SESSION_STORAGE_KEY).catch(() => ({}))
  const raw = (stored as Record<string, unknown>)[CHAIN_SESSION_STORAGE_KEY]
  if (!raw || typeof raw !== 'object') return null
  const sessions = Object.values(raw as Record<string, ApplicationSessionState>)
  const host = hostKey(pageUrl)
  const ranked = sessions.filter(
    (session) =>
      typeof session?.sessionId === 'string' &&
      session.job &&
      (hostKey(session.job.canonicalUrl || session.originalListingUrl || '') === host ||
        shouldReusePersistedSession(session, incoming)),
  )
  return ranked.sort((a, b) => (b.lastUpdatedAt ?? 0) - (a.lastUpdatedAt ?? 0))[0] ?? null
}

export async function persistSession(session: ApplicationSessionState): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return
  const stored = await chrome.storage.session.get(CHAIN_SESSION_STORAGE_KEY).catch(() => ({}))
  const map = {
    ...(((stored as Record<string, unknown>)[CHAIN_SESSION_STORAGE_KEY] as Record<
      string,
      ApplicationSessionState
    >) || {}),
  }
  map[session.sessionId] = session
  const trimmed = Object.fromEntries(
    Object.entries(map)
      .sort(([, a], [, b]) => (b.lastUpdatedAt ?? 0) - (a.lastUpdatedAt ?? 0))
      .slice(0, 8),
  )
  await chrome.storage.session.set({ [CHAIN_SESSION_STORAGE_KEY]: trimmed }).catch(() => undefined)
}

export async function clearPersistedSession(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return
  await chrome.storage.session.remove(CHAIN_SESSION_STORAGE_KEY).catch(() => undefined)
}
