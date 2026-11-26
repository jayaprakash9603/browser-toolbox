/**
 * Visual tokens for the Job Assistant tool. One type scale and one set of status tones, so every
 * tab reads as the same product. Sizes never go below 12px (`text-xs`); tones map to the
 * existing theme colours and have dark-mode variants.
 */

export type JaTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'live'

export const JA_TONE_CLASSES: Record<JaTone, string> = {
  neutral: 'bg-muted text-muted-foreground',
  info: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  danger: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  live: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
}

/** Panel padding used by every tab body. */
export const JA_PANEL_PADDING = 'p-4 md:p-5'

/** Inputs and selects share one height so filter bars line up. */
export const JA_FIELD_CLASSES = 'h-8 text-xs'

/** Section title and description. Titles are text-sm so they sit under the tool name. */
export const JA_SECTION_TITLE = 'text-sm font-semibold text-foreground'
export const JA_SECTION_DESCRIPTION = 'text-xs text-muted-foreground'
