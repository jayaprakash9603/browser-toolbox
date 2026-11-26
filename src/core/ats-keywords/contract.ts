/**
 * Framework-free contract for the "Generate ATS keywords" selection feature.
 *
 * Shared by the service worker (which talks to the backend and is the trust boundary) and the
 * injected in-page overlay (which only renders validated events). Pure functions only: no chrome.*,
 * no DOM, no React.
 */
import { z } from 'zod'

/** Matches the backend `SelectionIn.text` bound; longer selections are reported, never truncated. */
export const ATS_MAX_SELECTION_CHARS = 8000

export const ATS_CATEGORIES = [
  'technical_skill',
  'tool',
  'domain',
  'qualification',
  'other',
] as const

export type AtsCategory = (typeof ATS_CATEGORIES)[number]

export const ATS_OVERLAY_EVENT_MESSAGE = 'ATS_OVERLAY_EVENT'
export const ATS_OVERLAY_ACTION_MESSAGE = 'ATS_OVERLAY_ACTION'

export const ATS_OVERLAY_ACTIONS = ['stop', 'retry', 'close'] as const
export type AtsOverlayAction = (typeof ATS_OVERLAY_ACTIONS)[number]

export const atsKeywordEventSchema = z.object({
  seq: z.number().int().positive(),
  text: z.string().min(1).max(60),
  category: z.enum(ATS_CATEGORIES),
  excerpt: z.string().max(200).nullable(),
})

export const atsCompleteEventSchema = z.object({
  count: z.number().int().nonnegative(),
  dropped: z.number().int().nonnegative().optional(),
})

export type AtsSelectionCheck =
  | { ok: true; text: string }
  | { ok: false; reason: 'empty' | 'too_long' }

/** Validates the selection locally before any network work. Length is measured on the raw text. */
export function checkAtsSelection(raw: string | null | undefined): AtsSelectionCheck {
  const value = raw ?? ''
  if (value.length > ATS_MAX_SELECTION_CHARS) return { ok: false, reason: 'too_long' }
  const text = value.trim()
  if (!text) return { ok: false, reason: 'empty' }
  return { ok: true, text }
}

function collapse(value: string): string {
  return value.split(/\s+/).filter(Boolean).join(' ').toLowerCase()
}

/** A keyword is grounded only if it occurs in the selection (whitespace and case insensitive). */
export function isGroundedKeyword(keyword: string, selection: string): boolean {
  const needle = collapse(keyword)
  return needle.length > 0 && collapse(selection).includes(needle)
}

/** Events the service worker sends to the in-page overlay. Everything is plain, serializable data. */
export type AtsOverlayEvent =
  | { kind: 'status'; phase: 'connecting' | 'validated' }
  | {
      kind: 'keyword'
      seq: number
      text: string
      category: AtsCategory
      excerpt: string | null
    }
  | { kind: 'complete'; count: number }
  | { kind: 'error'; message: string }
  | { kind: 'cancelled' }
  | { kind: 'reset' }
  | { kind: 'dismiss' }

/** Every user-visible string the injected overlay needs; resolved by the service worker. */
export interface AtsOverlayLabels {
  title: string
  disclaimer: string
  privacy: string
  connecting: string
  keywordsFound: string
  done: string
  stop: string
  close: string
  copy: string
  copyAll: string
  copied: string
  retry: string
  cancelled: string
  stalled: string
  empty: string
  tooLong: string
  emptySelection: string
  signIn: string
  interrupted: string
  categories: Record<AtsCategory, string>
}
