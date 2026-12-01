/**
 * Phase 4 — Save Job popup decisions (Module 4.4, 14, 15).
 *
 * Pure logic only. The content script renders whatever `decideSavePromptView`
 * returns; the background stores the reducer state; the backend receives the
 * payload from `buildSaveDetectedPayload`. Nothing here sets an application to
 * "applied": saving a job is always status "saved".
 */
import type { PageDetectionResult } from './pageDetector'
import { isGenericJobTitle, isProfileLikeHeading } from './pageRules'
import type { ExtractedJobData } from './types'

export const SAVE_PROMPT_ACTIONS = ['SAVE_JOB', 'VIEW_DETAILS', 'IGNORE', 'REMIND_LATER'] as const
export type SavePromptAction = (typeof SAVE_PROMPT_ACTIONS)[number]

export type SavePromptView =
  | { kind: 'NONE' }
  | { kind: 'LISTING_NOTICE' }
  | { kind: 'SAVE_PROMPT'; actions: readonly SavePromptAction[] }

/** Per-page user choices kept by the extension (chrome.storage in production). */
export interface SavePromptState {
  /** Canonical URLs the user chose to ignore. Never prompted again. */
  ignoredUrls: string[]
  /** Canonical URLs already saved to Job Assistant. Never prompted again. */
  savedUrls: string[]
  /** canonical URL -> epoch ms before which the prompt stays hidden. */
  snoozedUntil: Record<string, number>
}

export const REMIND_LATER_MS = 24 * 60 * 60 * 1000
const MAX_IGNORED_URLS = 500
const MAX_SAVED_URLS = 500

export function emptySavePromptState(): SavePromptState {
  return { ignoredUrls: [], savedUrls: [], snoozedUntil: {} }
}

/** True when this posting URL is already in the tracker. */
export function isSavedJobUrl(state: SavePromptState, canonicalUrl: string): boolean {
  const needle = canonicalUrl.trim()
  if (!needle) return false
  return (state.savedUrls ?? []).includes(needle)
}

/** Records a saved posting URL so the save toast is not shown again. */
export function rememberSavedJobUrl(state: SavePromptState, canonicalUrl: string): SavePromptState {
  const url = canonicalUrl.trim()
  const savedUrls = state.savedUrls ?? []
  if (!url || savedUrls.includes(url)) return state
  return { ...state, savedUrls: [...savedUrls, url].slice(-MAX_SAVED_URLS) }
}

export interface SavePromptInput {
  enabled: boolean
  popupAction: PageDetectionResult['popupAction']
  canonicalUrl: string
  state: SavePromptState
  now: number
}

/**
 * Decides what the page indicator shows.
 * - Listing pages only ever get a notice, never a save prompt (Module 4.4).
 * - Detail pages get the save prompt unless the user ignored or snoozed the URL.
 */
export function decideSavePromptView(input: SavePromptInput): SavePromptView {
  if (!input.enabled) return { kind: 'NONE' }
  if (input.popupAction === 'SHOW_LISTING_NOTICE') return { kind: 'LISTING_NOTICE' }
  if (input.popupAction !== 'SHOW_SAVE_JOB_PROMPT') return { kind: 'NONE' }
  if (input.state.ignoredUrls.includes(input.canonicalUrl)) return { kind: 'NONE' }
  if (isSavedJobUrl(input.state, input.canonicalUrl)) return { kind: 'NONE' }
  const snoozed = input.state.snoozedUntil[input.canonicalUrl]
  if (typeof snoozed === 'number' && input.now < snoozed) return { kind: 'NONE' }
  return { kind: 'SAVE_PROMPT', actions: SAVE_PROMPT_ACTIONS }
}

/**
 * Applies the user's choice to the stored prompt state. Returns a new object.
 * SAVE_JOB records the URL as already saved so the toast does not return.
 * VIEW_DETAILS does not change prompt state; the caller opens Job Assistant.
 */
export function applySavePromptChoice(
  state: SavePromptState,
  canonicalUrl: string,
  choice: SavePromptAction,
  now: number,
): SavePromptState {
  if (choice === 'IGNORE') {
    if (state.ignoredUrls.includes(canonicalUrl)) return state
    const ignoredUrls = [...state.ignoredUrls, canonicalUrl].slice(-MAX_IGNORED_URLS)
    return { ...state, ignoredUrls }
  }
  if (choice === 'REMIND_LATER') {
    return {
      ...state,
      snoozedUntil: { ...state.snoozedUntil, [canonicalUrl]: now + REMIND_LATER_MS },
    }
  }
  if (choice === 'SAVE_JOB') return rememberSavedJobUrl(state, canonicalUrl)
  return state
}

export interface SaveDetectedJobInput {
  title: string | null
  company: string | null
  location: string | null
  workMode: string | null
  employmentType: string | null
  portalName: string | null
  portalId: string | null
  pageType: string
  canonicalUrl: string
  url: string
  requisitionId: string | null
  description: string | null
  salaryRange: string | null
  detectionConfidence: number
}

/** Body for `POST /ja/jobs/save-detected`. Status is fixed to "saved" by design. */
export interface SaveDetectedPayload {
  title: string
  company_name: string | null
  location: string | null
  work_mode: string | null
  employment_type: string | null
  source: string
  portal_type: string
  source_type: 'browser_detected'
  url: string
  canonical_url: string
  requisition_id: string | null
  description: string | null
  salary_range: string | null
  detection_confidence: number
}

const MAX_DESCRIPTION_CHARS = 12000

/**
 * Builds the save request. Returns null when there is no usable title, since a
 * job without a title is not saved (Module 5 "missing values stay null").
 */
export function buildSaveDetectedPayload(input: SaveDetectedJobInput): SaveDetectedPayload | null {
  const title = input.title?.trim()
  if (!title) return null
  const confidence = Math.max(0, Math.min(100, Math.round(input.detectionConfidence)))
  return {
    title: title.slice(0, 240),
    company_name: trimOrNull(input.company, 160),
    location: trimOrNull(input.location, 160),
    work_mode: trimOrNull(input.workMode, 32),
    employment_type: trimOrNull(input.employmentType, 48),
    source: trimOrNull(input.portalName, 80) ?? 'unknown',
    portal_type: trimOrNull(input.portalId, 40) ?? trimOrNull(input.pageType?.toLowerCase(), 40) ?? 'generic',
    source_type: 'browser_detected',
    url: input.url.slice(0, 1000),
    canonical_url: input.canonicalUrl.slice(0, 1000),
    requisition_id: trimOrNull(input.requisitionId, 120),
    description: input.description ? input.description.slice(0, MAX_DESCRIPTION_CHARS) : null,
    salary_range: trimOrNull(input.salaryRange, 120),
    detection_confidence: confidence,
  }
}

function trimOrNull(value: string | null | undefined, max: number): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed.slice(0, max) : null
}

export function usableDetectedTitle(title: string | null | undefined): string | null {
  const trimmed = title?.replace(/\s+/g, ' ').trim() ?? ''
  if (!trimmed || isGenericJobTitle(trimmed) || isProfileLikeHeading(trimmed)) return null
  return trimmed
}

export interface DetectedJobCopy {
  kicker: string
  headline: string
  company: string
  facts: string
}

/** Human-readable lines for the in-page save toast. Empty headline means do not show it. */
export function formatDetectedJobCopy(
  job: Pick<ExtractedJobData, 'jobTitle' | 'companyName' | 'jobLocation' | 'workMode' | 'employmentType' | 'salaryRange' | 'portalName'>,
  fallbackCompany?: string | null,
): DetectedJobCopy {
  const headline = usableDetectedTitle(job.jobTitle) ?? ''
  const company = (job.companyName || fallbackCompany || job.portalName || '').trim()
  const facts = [job.jobLocation, job.workMode, job.employmentType, job.salaryRange].filter(Boolean).join(' · ')
  return {
    kicker: 'Job found',
    headline,
    company,
    facts,
  }
}
