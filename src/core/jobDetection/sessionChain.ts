/**
 * Job-identity mismatch guard for chained application sessions.
 * Two pages belong to the same application only when their identifying
 * fields agree. Candidate personal data is never used as a match key.
 */
import { isGenericJobTitle } from './pageRules'

export interface JobIdentityHint {
  jobTitle?: string | null
  companyName?: string | null
  requisitionId?: string | null
  jobId?: string | null
  canonicalUrl?: string | null
  originalJobUrl?: string | null
}

export type ChainLinkDecision =
  | { action: 'same_session'; reason: 'identical_url' | 'shared_requisition' | 'title_and_company' }
  | { action: 'new_session'; reason: 'conflicting_requisition' | 'conflicting_identity' | 'insufficient_identity' }

function norm(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
}

function titleKey(value: string | null | undefined): string {
  const cleaned = norm(value)
  if (!cleaned || isGenericJobTitle(cleaned)) return ''
  return cleaned
}

function sameUrl(a: string, b: string): boolean {
  if (!a || !b) return false
  return a.replace(/\/+$/, '').toLowerCase() === b.replace(/\/+$/, '').toLowerCase()
}

/**
 * Decide whether a landing page (child tab, redirect, iframe) belongs to the
 * active job session or is a different application that must not be linked.
 */
export function decideChainLink(previous: JobIdentityHint, incoming: JobIdentityHint): ChainLinkDecision {
  const prevReq = norm(previous.requisitionId || previous.jobId)
  const nextReq = norm(incoming.requisitionId || incoming.jobId)
  if (prevReq && nextReq && prevReq === nextReq) {
    return { action: 'same_session', reason: 'shared_requisition' }
  }
  if (prevReq && nextReq && prevReq !== nextReq) {
    return { action: 'new_session', reason: 'conflicting_requisition' }
  }

  const prevUrl = previous.canonicalUrl || previous.originalJobUrl || ''
  const nextUrl = incoming.canonicalUrl || incoming.originalJobUrl || ''
  if (sameUrl(prevUrl, nextUrl)) {
    return { action: 'same_session', reason: 'identical_url' }
  }

  const prevTitle = titleKey(previous.jobTitle)
  const nextTitle = titleKey(incoming.jobTitle)
  const prevCompany = norm(previous.companyName)
  const nextCompany = norm(incoming.companyName)

  if (prevTitle && nextTitle && prevTitle !== nextTitle && prevCompany && nextCompany && prevCompany !== nextCompany) {
    return { action: 'new_session', reason: 'conflicting_identity' }
  }
  if (prevTitle && nextTitle && prevTitle !== nextTitle && (prevCompany === nextCompany || !prevCompany || !nextCompany)) {
    // Same company, different role — a different application.
    return { action: 'new_session', reason: 'conflicting_identity' }
  }
  if (prevTitle && nextTitle && prevTitle === nextTitle) {
    if (!prevCompany || !nextCompany || prevCompany === nextCompany) {
      return { action: 'same_session', reason: 'title_and_company' }
    }
    return { action: 'new_session', reason: 'conflicting_identity' }
  }
  if (prevCompany && nextCompany && prevCompany === nextCompany && !nextTitle) {
    return { action: 'same_session', reason: 'title_and_company' }
  }
  if (!nextTitle && !nextReq && !nextUrl) {
    return { action: 'new_session', reason: 'insufficient_identity' }
  }
  // Incoming page has weak identity (e.g. a generic ATS login). Keep the chain.
  if (!nextTitle && !nextReq) {
    return { action: 'same_session', reason: 'title_and_company' }
  }
  if (!prevTitle && !prevReq) {
    return { action: 'same_session', reason: 'title_and_company' }
  }
  return { action: 'new_session', reason: 'insufficient_identity' }
}

export interface SerializedChainSession {
  sessionId: string
  chainStage: string
  progressState: string
  job: JobIdentityHint
  originalListingUrl: string | null
  redirectUrls: string[]
  applicationId: string | null
  updatedAt: number
  tabId?: number
}

export function sessionToHint(session: {
  job: JobIdentityHint
}): JobIdentityHint {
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
  stored: { job: JobIdentityHint },
  incoming: JobIdentityHint,
): boolean {
  return decideChainLink(sessionToHint(stored), incoming).action === 'same_session'
}

export function mergeRedirectUrl(session: SerializedChainSession, url: string): SerializedChainSession {
  const trimmed = url.trim()
  if (!trimmed || session.redirectUrls.includes(trimmed)) return session
  return { ...session, redirectUrls: [...session.redirectUrls, trimmed].slice(-40), updatedAt: Date.now() }
}
