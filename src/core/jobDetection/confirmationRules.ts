/**
 * Phase 7 — confirmation phrase matching with false-positive exclusions (Module 9.2).
 *
 * A confirmation phrase only counts when it is not inside a sentence about
 * something else: a saved profile, an uploaded resume, a job alert, a saved
 * draft or a new account. Example: "Your profile has been saved" must not mark
 * a job application as submitted.
 */

/** Context words that turn a confirmation-like phrase into an unrelated message. */
export const CONFIRMATION_FALSE_POSITIVE_RE: readonly RegExp[] = [
  /\bprofile\b/i,
  /\bresume\b/i,
  /\bcv\b/i,
  /\bjob\s+alerts?\b/i,
  /\balerts?\b/i,
  /\bdrafts?\b/i,
  /\baccount\b/i,
  /\bfilters?\b/i,
  /\bcoupon\b/i,
  /\bnewsletter\b/i,
  /\bsubscri(?:be|ption)\b/i,
]

/** How many characters around a phrase match are checked for exclusion context. */
const CONTEXT_WINDOW = 90

export interface ConfirmationScan {
  /** Phrases with a valid application context. */
  matched: string[]
  /** Phrases found but excluded by false-positive context. */
  excluded: string[]
}

export function scanConfirmationPhrases(
  text: string,
  phrases: ReadonlyArray<readonly [string, RegExp]>,
): ConfirmationScan {
  const matched: string[] = []
  const excluded: string[] = []
  for (const [label, regex] of phrases) {
    const found = regex.exec(text)
    if (!found) continue
    const start = Math.max(0, found.index - CONTEXT_WINDOW)
    const end = Math.min(text.length, found.index + found[0].length + CONTEXT_WINDOW)
    const window = text.slice(start, end)
    if (CONFIRMATION_FALSE_POSITIVE_RE.some((re) => re.test(window))) {
      excluded.push(label)
    } else {
      matched.push(label)
    }
  }
  return { matched, excluded }
}
