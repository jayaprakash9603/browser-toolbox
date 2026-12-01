/**
 * Shared confidence bands for job-page capture (values from rules/bands.json).
 *
 *   below silentMin          LOCAL     local only, nothing sent
 *   silentMin .. promptMin-1 SILENT    no popup, nothing sent by default
 *   promptMin .. promptMax   PROMPT    identity prompt; capture starts only after the candidate accepts
 *   eligibleMin and above    ELIGIBLE  eligible for capture, subject to the backend gate
 *
 * The backend re-derives the same band from sanitized features (domain/bands.py).
 */
import rawBands from './rules/bands.json'

export interface CaptureBandConfig {
  version: string
  silentMin: number
  promptMin: number
  promptMax: number
  eligibleMin: number
}

export type CaptureBand = 'LOCAL' | 'SILENT' | 'PROMPT' | 'ELIGIBLE'

export const CAPTURE_BANDS: CaptureBandConfig = rawBands as CaptureBandConfig

/** Integer 0 to 100 score to capture band. Non-finite input is treated as LOCAL. */
export function captureBand(score: number, bands: CaptureBandConfig = CAPTURE_BANDS): CaptureBand {
  if (!Number.isFinite(score)) return 'LOCAL'
  const value = Math.round(score)
  if (value >= bands.eligibleMin) return 'ELIGIBLE'
  if (value >= bands.promptMin) return 'PROMPT'
  if (value >= bands.silentMin) return 'SILENT'
  return 'LOCAL'
}
