export type SubmissionSubEvent =
  | 'CLICK_DETECTED'
  | 'REQUEST_STARTED'
  | 'VALIDATION_FAILED'
  | 'NETWORK_ERROR'
  | 'SUCCESS_SURFACE'
  | 'CONFIRMATION_IDS'

export interface SubmissionTrace {
  events: Array<{ type: SubmissionSubEvent; at: number; detail?: string }>
  lastValidationError: string | null
}

export function emptySubmissionTrace(): SubmissionTrace {
  return { events: [], lastValidationError: null }
}

export function pushSubmissionEvent(
  trace: SubmissionTrace,
  type: SubmissionSubEvent,
  detail?: string,
  now = Date.now(),
): SubmissionTrace {
  return {
    events: [...trace.events, { type, at: now, detail }].slice(-20),
    lastValidationError: type === 'VALIDATION_FAILED' ? detail ?? trace.lastValidationError : trace.lastValidationError,
  }
}

export function confirmationBelongsToSession(input: {
  sessionJobTitle?: string | null
  sessionCompany?: string | null
  pageText: string
}): boolean {
  const title = (input.sessionJobTitle ?? '').trim().toLowerCase()
  const company = (input.sessionCompany ?? '').trim().toLowerCase()
  const haystack = input.pageText.toLowerCase()
  if (!title && !company) return false
  if (title && haystack.includes(title)) return true
  if (company && haystack.includes(company)) return true
  return false
}
