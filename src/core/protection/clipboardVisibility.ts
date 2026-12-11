export const VISIBLE_MATCH_LENGTH = 48

export function normalizeVisibleText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/**
 * True when the start of the copied text is readable on the page. Matching is whitespace-tolerant
 * so wrapped commands still match, and the caller supplies rendered text from the whole page
 * plus visible form-field values, so commands shown in a textarea count as visible.
 */
export function commandVisibleIn(command: string, visibleTexts: readonly string[]): boolean {
  const needle = normalizeVisibleText(command).slice(0, VISIBLE_MATCH_LENGTH)
  if (!needle) return false
  return visibleTexts.some((text) => normalizeVisibleText(text).includes(needle))
}
