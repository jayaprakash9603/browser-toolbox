export interface FormattedBackendProblem {
  title: string
  detail: string
  hint?: string
  code: string | null
  field: 'email' | 'password' | null
}

const CODE_COPY: Record<
  string,
  { title: string; hint?: string; field?: FormattedBackendProblem['field'] }
> = {
  'auth.invalid_credentials': {
    title: 'Couldn’t sign in',
    hint: 'Check the email and password, or create an account if you have not registered yet.',
    field: 'password',
  },
  'auth.password_rejected': {
    title: 'Choose a stronger password',
    hint: 'Use at least 10 characters, and avoid using your email as the password.',
    field: 'password',
  },
  'auth.account_suspended': {
    title: 'Account suspended',
    hint: 'Contact an administrator if you believe this is a mistake.',
  },
  'auth.registration_closed': {
    title: 'Registration is closed',
    hint: 'Ask an administrator to create an account, or sign in if you already have one.',
  },
  'auth.refresh_invalid': {
    title: 'Session expired',
    hint: 'Sign in again to continue.',
  },
  'auth.identity_rejected': {
    title: 'Sign-in was rejected',
  },
  'auth.email_unverified': {
    title: 'Email not verified',
    hint: 'Open the verification link from your inbox, then try again.',
    field: 'email',
  },
}

const DETAIL_CODES: Record<string, string> = {
  'The email or password is incorrect.': 'auth.invalid_credentials',
  'This account is suspended.': 'auth.account_suspended',
  'Registration is closed.': 'auth.registration_closed',
  'Sign in again.': 'auth.refresh_invalid',
  'Use at least 10 characters.': 'auth.password_rejected',
  'Choose a stronger password': 'auth.password_rejected',
}

function codeFromType(type: string): string {
  const urn = type.replace(/^urn:bt:problem:/i, '')
  return urn.replace(/_/g, '.')
}

function asField(value: unknown): FormattedBackendProblem['field'] {
  if (value === 'email' || value === 'password') return value
  return null
}

function withKnownCopy(
  code: string | null,
  detail: string,
  title: string,
  field: FormattedBackendProblem['field'] = null,
): FormattedBackendProblem {
  const fromDetail = Object.entries(DETAIL_CODES).find(([text]) => detail.includes(text))?.[1]
  const resolved = (code && CODE_COPY[code] ? code : fromDetail) ?? code
  const known = resolved ? CODE_COPY[resolved] : undefined
  return {
    title: known?.title ?? title,
    detail,
    hint: known?.hint,
    code: resolved,
    field: field ?? known?.field ?? null,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const json: unknown = JSON.parse(raw.slice(start, end + 1))
    return isRecord(json) ? json : null
  } catch {
    return null
  }
}

function firstFieldError(json: Record<string, unknown>): { field: FormattedBackendProblem['field']; message: string } | null {
  const errors = json.errors
  if (!Array.isArray(errors) || errors.length === 0) return null
  const first = errors[0]
  if (!isRecord(first)) return null
  const message = typeof first.message === 'string' ? first.message.trim() : ''
  if (!message) return null
  return { field: asField(first.field), message }
}

export function parseBackendProblem(raw: string): FormattedBackendProblem {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { title: 'Something went wrong', detail: 'Please try again.', code: null, field: null }
  }

  const json = extractJsonObject(trimmed)
  if (json) {
    const type = typeof json.type === 'string' ? json.type : ''
    const codeRaw = typeof json.code === 'string' ? json.code : codeFromType(type)
    const code = codeRaw.replace(/_/g, '.')
    const fieldError = firstFieldError(json)
    const detail =
      fieldError?.message ||
      (typeof json.detail === 'string' && json.detail.trim()) ||
      (typeof json.title === 'string' && json.title !== 'Authentication required' ? json.title : '') ||
      'Please try again.'
    const titleFromApi =
      typeof json.title === 'string' && json.title !== 'Authentication required' ? json.title : null
    return withKnownCopy(code || null, detail, titleFromApi ?? 'Something went wrong', fieldError?.field ?? null)
  }

  const detail = trimmed.length > 180 && !trimmed.startsWith('{') ? `${trimmed.slice(0, 177)}…` : trimmed
  return withKnownCopy(null, detail, 'Something went wrong')
}

export function formatBackendError(error: unknown): FormattedBackendProblem {
  if (error instanceof Error) return parseBackendProblem(error.message)
  if (typeof error === 'string') return parseBackendProblem(error)
  return { title: 'Something went wrong', detail: 'Please try again.', code: null, field: null }
}

export function problemThrowMessage(raw: string): string {
  const parsed = parseBackendProblem(raw)
  return parsed.detail
}