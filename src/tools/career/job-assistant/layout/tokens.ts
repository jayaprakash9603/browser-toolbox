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
export const JA_PANEL_PADDING = 'p-3 md:p-4 lg:p-5'

/** Stitch workspace horizontal inset (16px / 24px). */
export const JA_PAGE_INSET_X = 'px-4 md:px-6'

/** Stitch workspace inset. Top is tighter than `py-xl` so the Board toolbar sits closer to the tabs. */
export const JA_PAGE_INSET = `${JA_PAGE_INSET_X} pt-3 pb-4`

/** Strip default attached-tab card chrome; underline panels sit on the canvas. */
export const JA_TAB_PANEL =
  'mt-0 min-h-0 flex-1 rounded-none border-0 bg-transparent p-0 shadow-none data-[state=active]:flex data-[state=active]:flex-col'

/** Inputs and selects share one height so filter bars line up. */
export const JA_FIELD_CLASSES = 'h-9 text-sm'

/** Elevated surface used for cards across Job Assistant tabs (Stitch `rounded-md`). */
export const JA_CARD_CLASSES =
  'rounded-md border border-border bg-card shadow-[0_1px_2px_rgba(16,24,40,0.04)] dark:shadow-none'

/** Kanban lane shell — Stitch `surface-secondary` column. */
export const JA_KANBAN_COLUMN_CLASSES =
  'shrink-0 rounded-md border border-border bg-muted p-3 flex flex-col gap-3'

/** Interactive application card on the board. */
export const JA_KANBAN_CARD_CLASSES =
  'rounded-md border border-border bg-card p-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-[transform,border-color,box-shadow] duration-150 hover:border-border hover:-translate-y-px hover:shadow-sm motion-reduce:transition-none motion-reduce:hover:translate-y-0'

/** Stage jump pill in the horizontal strip. */
export const JA_STAGE_PILL_BASE =
  'inline-flex h-7 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

export const JA_STAGE_PILL_ACTIVE =
  'border-border bg-card text-foreground shadow-[0_1px_2px_rgba(16,24,40,0.04)]'

/** Section title and description. Titles are text-sm so they sit under the tool name. */
export const JA_SECTION_TITLE = 'text-[15px] font-semibold tracking-tight text-foreground'
export const JA_SECTION_DESCRIPTION = 'text-xs text-muted-foreground'
