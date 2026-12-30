/**
 * Caps the engine's undo journal. The vendored HistoryStack keeps every entry with no limit
 * (vendor/mind-elixir/src/utils/historyStack.ts), so a long session would grow memory without bound.
 *
 * The stack's `entries` and `index` fields are private in TypeScript but plain properties at runtime.
 * This reaches into them on purpose and guards for their shape, so an unexpected engine change makes
 * the cap a no-op instead of corrupting history. The frozen vendor tree is never edited.
 */
export const MAX_UNDO_STEPS = 200

interface TrimmableHistory {
  entries: unknown[]
  index: number
}

function isTrimmable(value: unknown): value is TrimmableHistory {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as { entries?: unknown; index?: unknown }
  return Array.isArray(candidate.entries) && typeof candidate.index === 'number'
}

/** Drops the oldest entries beyond `max`. Returns how many were removed (0 when nothing changed or the shape is unknown). */
export function trimUndoStack(stack: unknown, max: number = MAX_UNDO_STEPS): number {
  if (!isTrimmable(stack)) return 0
  const excess = stack.entries.length - max
  if (excess <= 0) return 0
  stack.entries.splice(0, excess)
  stack.index = Math.max(0, stack.index - excess)
  return excess
}
