export type FieldValueSource = 'user' | 'autofill' | 'unknown'

export interface TrackedFieldState {
  key: string
  group: string | null
  populated: boolean
  required: boolean
  source: FieldValueSource
  updatedAt: number
}

export interface FormFillProvenance {
  fields: Record<string, TrackedFieldState>
  autofillCount: number
  userCount: number
}

export function emptyProvenance(): FormFillProvenance {
  return { fields: {}, autofillCount: 0, userCount: 0 }
}

export function recordFieldChange(
  prev: FormFillProvenance,
  input: { key: string; group?: string | null; required?: boolean; source: FieldValueSource; now?: number },
): FormFillProvenance {
  const now = input.now ?? Date.now()
  const nextField: TrackedFieldState = {
    key: input.key,
    group: input.group ?? null,
    populated: true,
    required: Boolean(input.required),
    source: input.source,
    updatedAt: now,
  }
  const fields = { ...prev.fields, [input.key]: nextField }
  const values = Object.values(fields)
  return {
    fields,
    autofillCount: values.filter((field) => field.source === 'autofill').length,
    userCount: values.filter((field) => field.source === 'user').length,
  }
}

export const FORM_MEMORY_FILLED_EVENT = 'bt-form-memory-filled'
export const JOB_DETECTOR_FIELD_SOURCE_ATTR = 'data-bt-fill-source'

export function markAutofillElement(el: Element): void {
  el.setAttribute(JOB_DETECTOR_FIELD_SOURCE_ATTR, 'autofill')
}

export function sourceFromElement(el: Element | null): FieldValueSource {
  if (!el) return 'unknown'
  if (el.getAttribute(JOB_DETECTOR_FIELD_SOURCE_ATTR) === 'autofill') return 'autofill'
  return 'user'
}
