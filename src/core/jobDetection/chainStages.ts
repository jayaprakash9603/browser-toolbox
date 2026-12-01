/**
 * Maps the 12-stage detection chain onto the existing progress machine
 * without replacing ApplicationProgressState.
 */
import type { ApplicationProgressState, DetectionChainStage, PageClassification } from './types'

const STAGE_RANK: Record<DetectionChainStage, number> = {
  JOB_LISTING: 0,
  JOB_DETAILS: 1,
  APPLY_ACTION_DETECTED: 2,
  APPLICATION_STARTED: 3,
  APPLICATION_FORM: 4,
  APPLICATION_FORM_FILLING: 5,
  APPLICATION_REVIEW: 6,
  FINAL_SUBMISSION_ATTEMPTED: 7,
  SUBMISSION_CONFIRMATION: 8,
  EMAIL_VERIFICATION_PENDING: 9,
  EMAIL_CONFIRMATION_RECEIVED: 10,
  APPLICATION_TRACKED: 11,
}

export function chainStageRank(stage: DetectionChainStage): number {
  return STAGE_RANK[stage]
}

export function nextExpectedStage(stage: DetectionChainStage): DetectionChainStage | null {
  const rank = STAGE_RANK[stage]
  const entries = Object.entries(STAGE_RANK) as Array<[DetectionChainStage, number]>
  const next = entries.find(([, value]) => value === rank + 1)
  return next?.[0] ?? null
}

export function progressStateToChainStage(
  state: ApplicationProgressState,
  classification?: PageClassification,
): DetectionChainStage {
  if (state === 'CONFIRMED') return 'SUBMISSION_CONFIRMATION'
  if (state === 'APPLICATION_SUBMITTED' || state === 'CONFIRMATION_PENDING') {
    return 'FINAL_SUBMISSION_ATTEMPTED'
  }
  if (state === 'SUBMISSION_ATTEMPTED' || state === 'APPLICATION_FAILURE') {
    return 'FINAL_SUBMISSION_ATTEMPTED'
  }
  if (state === 'FORM_COMPLETED' && classification === 'APPLICATION_REVIEW') return 'APPLICATION_REVIEW'
  if (state === 'FORM_COMPLETED' || state === 'RESUME_UPLOADED' || state === 'FORM_IN_PROGRESS') {
    return 'APPLICATION_FORM_FILLING'
  }
  if (state === 'APPLICATION_STARTED') {
    return classification === 'JOB_APPLICATION_FORM' || classification === 'APPLICATION_REVIEW'
      ? 'APPLICATION_FORM'
      : 'APPLICATION_STARTED'
  }
  if (state === 'VIEWING_JOB') {
    return classification === 'JOB_LISTING' || classification === 'JOB_SEARCH_RESULTS'
      ? 'JOB_LISTING'
      : 'JOB_DETAILS'
  }
  if (classification === 'JOB_LISTING' || classification === 'JOB_SEARCH_RESULTS') return 'JOB_LISTING'
  if (classification === 'APPLICATION_REVIEW') return 'APPLICATION_REVIEW'
  if (classification === 'JOB_APPLICATION_FORM') return 'APPLICATION_FORM'
  if (classification === 'APPLICATION_SUCCESS') return 'SUBMISSION_CONFIRMATION'
  return 'JOB_DETAILS'
}

export function chainStageToProgressState(stage: DetectionChainStage): ApplicationProgressState {
  switch (stage) {
    case 'JOB_LISTING':
    case 'JOB_DETAILS':
      return 'VIEWING_JOB'
    case 'APPLY_ACTION_DETECTED':
    case 'APPLICATION_STARTED':
      return 'APPLICATION_STARTED'
    case 'APPLICATION_FORM':
      return 'FORM_IN_PROGRESS'
    case 'APPLICATION_FORM_FILLING':
      return 'FORM_IN_PROGRESS'
    case 'APPLICATION_REVIEW':
      return 'FORM_COMPLETED'
    case 'FINAL_SUBMISSION_ATTEMPTED':
      return 'SUBMISSION_ATTEMPTED'
    case 'SUBMISSION_CONFIRMATION':
      return 'CONFIRMED'
    case 'EMAIL_VERIFICATION_PENDING':
      return 'APPLICATION_SUBMITTED'
    case 'EMAIL_CONFIRMATION_RECEIVED':
    case 'APPLICATION_TRACKED':
      return 'CONFIRMED'
    default:
      return 'IDLE'
  }
}

export function advanceChainStage(
  current: DetectionChainStage,
  proposed: DetectionChainStage,
): DetectionChainStage {
  return STAGE_RANK[proposed] >= STAGE_RANK[current] ? proposed : current
}
