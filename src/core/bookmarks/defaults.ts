import type { CollectionColor } from './model'

export const COLLECTION_COLORS: readonly CollectionColor[] = [
  'indigo',
  'violet',
  'emerald',
  'amber',
  'sky',
  'rose',
  'slate',
  'teal',
]

export const COLLECTION_COLOR_CLASS: Record<CollectionColor, string> = {
  indigo: 'bg-primary/12 text-primary',
  violet: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
  emerald: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-400',
  sky: 'bg-sky-500/12 text-sky-700 dark:text-sky-400',
  rose: 'bg-rose-500/12 text-rose-700 dark:text-rose-400',
  slate: 'bg-slate-500/12 text-slate-700 dark:text-slate-300',
  teal: 'bg-teal-500/12 text-teal-700 dark:text-teal-400',
}

export const COLLECTION_TEXT_CLASS: Record<CollectionColor, string> = {
  indigo: 'text-primary',
  violet: 'text-violet-600 dark:text-violet-400',
  emerald: 'text-emerald-600 dark:text-emerald-400',
  amber: 'text-amber-600 dark:text-amber-400',
  sky: 'text-sky-600 dark:text-sky-400',
  rose: 'text-rose-500 dark:text-rose-400',
  slate: 'text-slate-600 dark:text-slate-300',
  teal: 'text-teal-600 dark:text-teal-400',
}
