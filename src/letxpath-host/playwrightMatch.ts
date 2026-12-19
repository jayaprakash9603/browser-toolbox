/**
 * On-demand match counts for Playwright locator expressions, such as `getByTestId('user-field')`.
 *
 * DOM selectors are counted at pick time. Playwright expressions are counted when the studio asks, because the
 * evaluator walks the DOM and needs the live page. Wraps upstream evaluatePlaywrightLocator from
 * vendor/letxpath/app/src/playwrightEvaluator.ts. Never throws, so one bad expression cannot break the page.
 */
import { evaluatePlaywrightLocator } from '@letxpath-upstream/app/src/playwrightEvaluator'

export interface PlaywrightMatchCount {
  matchCount: number
  error?: string
}

export function countPlaywrightMatches(expression: string, doc: Document = document): PlaywrightMatchCount {
  const trimmed = expression.trim()
  if (trimmed === '') return { matchCount: 0, error: 'Empty locator' }
  try {
    return { matchCount: evaluatePlaywrightLocator(trimmed, doc).length }
  } catch (error) {
    return { matchCount: 0, error: error instanceof Error ? error.message : String(error) }
  }
}
