import { describe, expect, it } from 'vitest'

import golden from '@/core/jobDetection/rules/page_identity_golden.json'
import { CAPTURE_BANDS, captureBand } from '@/core/jobDetection/bands'
import { identifyPage, type PageIdentityInput } from '@/core/jobDetection/pageIdentity'

/** Same inputs as the backend parity test. Both sides must produce the same results. */
const DEFAULTS: PageIdentityInput = {
  url: 'https://example.test/',
  restricted: false,
  hasCaptcha: false,
  title: '',
  headings: [],
  pathLooksCareers: false,
  hostLooksCareers: false,
  knownCareerSite: false,
  atsHost: false,
  embeddedAtsFrame: false,
  distinctJobLinks: 0,
  searchFormWithJobAndLocation: false,
  filterControlCount: 0,
  resultCountText: false,
  careerNavLinkCount: 0,
  validJobPostingCount: 0,
  jobPostingMatchesVisibleTitle: false,
  applyControl: false,
  proseHeavy: false,
}

describe('page identity golden cases (shared with the backend)', () => {
  for (const testCase of golden.cases) {
    it(testCase.name, () => {
      const result = identifyPage({ ...DEFAULTS, ...(testCase.input as Partial<PageIdentityInput>) })
      expect(result.kind).toBe(testCase.expected.kind)
      expect(result.score).toBe(testCase.expected.score)
      expect(result.displayAllowed).toBe(testCase.expected.displayAllowed)
      expect(result.detailGate).toBe(testCase.expected.detailGate)
    })
  }
})

describe('shared capture bands', () => {
  it('reads the same cut points the backend uses', () => {
    expect(CAPTURE_BANDS.silentMin).toBe(60)
    expect(CAPTURE_BANDS.promptMin).toBe(70)
    expect(CAPTURE_BANDS.promptMax).toBe(80)
    expect(CAPTURE_BANDS.eligibleMin).toBe(81)
  })

  it('maps scores to bands at the boundaries', () => {
    expect(captureBand(59)).toBe('LOCAL')
    expect(captureBand(60)).toBe('SILENT')
    expect(captureBand(69)).toBe('SILENT')
    expect(captureBand(70)).toBe('PROMPT')
    expect(captureBand(80)).toBe('PROMPT')
    expect(captureBand(81)).toBe('ELIGIBLE')
    expect(captureBand(Number.NaN)).toBe('LOCAL')
  })
})
