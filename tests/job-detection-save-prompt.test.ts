import { describe, expect, it } from 'vitest'

import {
  applySavePromptChoice,
  buildSaveDetectedPayload,
  decideSavePromptView,
  emptySavePromptState,
  formatDetectedJobCopy,
  REMIND_LATER_MS,
  type SaveDetectedJobInput,
  usableDetectedTitle,
} from '@/core/jobDetection'

const URL_A = 'https://boards.greenhouse.io/acme/jobs/1'
const NOW = 1_000_000

function input(popupAction: 'NONE' | 'SHOW_SAVE_JOB_PROMPT' | 'SHOW_LISTING_NOTICE', extra: Partial<Parameters<typeof decideSavePromptView>[0]> = {}) {
  return { enabled: true, popupAction, canonicalUrl: URL_A, state: emptySavePromptState(), now: NOW, ...extra }
}

describe('save prompt action matrix (Module 4.4)', () => {
  it('shows the four actions on a detail page with a save prompt', () => {
    expect(decideSavePromptView(input('SHOW_SAVE_JOB_PROMPT'))).toEqual({
      kind: 'SAVE_PROMPT',
      actions: ['SAVE_JOB', 'VIEW_DETAILS', 'IGNORE', 'REMIND_LATER'],
    })
  })

  it('never shows a save prompt on a listing page, only a notice', () => {
    expect(decideSavePromptView(input('SHOW_LISTING_NOTICE'))).toEqual({ kind: 'LISTING_NOTICE' })
  })

  it('shows nothing when the detector did not ask for a popup', () => {
    expect(decideSavePromptView(input('NONE'))).toEqual({ kind: 'NONE' })
  })

  it('shows nothing when monitoring is disabled', () => {
    expect(decideSavePromptView(input('SHOW_SAVE_JOB_PROMPT', { enabled: false }))).toEqual({ kind: 'NONE' })
    expect(decideSavePromptView(input('SHOW_LISTING_NOTICE', { enabled: false }))).toEqual({ kind: 'NONE' })
  })

  it('does not prompt a posting URL that is already saved', () => {
    const state = applySavePromptChoice(emptySavePromptState(), URL_A, 'SAVE_JOB', NOW)
    expect(decideSavePromptView(input('SHOW_SAVE_JOB_PROMPT', { state }))).toEqual({ kind: 'NONE' })
    expect(
      decideSavePromptView(input('SHOW_SAVE_JOB_PROMPT', { state, canonicalUrl: 'https://other.example/job/2' })).kind,
    ).toBe('SAVE_PROMPT')
  })

  it('stops prompting a URL the user ignored', () => {
    const state = applySavePromptChoice(emptySavePromptState(), URL_A, 'IGNORE', NOW)
    expect(decideSavePromptView(input('SHOW_SAVE_JOB_PROMPT', { state }))).toEqual({ kind: 'NONE' })
  })

  it('hides the prompt during the remind-later window and shows it afterwards', () => {
    const state = applySavePromptChoice(emptySavePromptState(), URL_A, 'REMIND_LATER', NOW)
    expect(decideSavePromptView(input('SHOW_SAVE_JOB_PROMPT', { state, now: NOW + 1000 }))).toEqual({ kind: 'NONE' })
    expect(
      decideSavePromptView(input('SHOW_SAVE_JOB_PROMPT', { state, now: NOW + REMIND_LATER_MS })).kind,
    ).toBe('SAVE_PROMPT')
  })

  it('ignore and remind-later do not change other URLs', () => {
    const state = applySavePromptChoice(emptySavePromptState(), URL_A, 'IGNORE', NOW)
    expect(
      decideSavePromptView(input('SHOW_SAVE_JOB_PROMPT', { state, canonicalUrl: 'https://other.example/job/2' })).kind,
    ).toBe('SAVE_PROMPT')
  })

  it('does not duplicate ignored URLs and caps the list', () => {
    let state = applySavePromptChoice(emptySavePromptState(), URL_A, 'IGNORE', NOW)
    state = applySavePromptChoice(state, URL_A, 'IGNORE', NOW)
    expect(state.ignoredUrls).toEqual([URL_A])
    for (let i = 0; i < 600; i++) state = applySavePromptChoice(state, `https://x.example/${i}`, 'IGNORE', NOW)
    expect(state.ignoredUrls.length).toBe(500)
  })

  it('SAVE_JOB records the URL so the prompt does not return', () => {
    const saved = applySavePromptChoice(emptySavePromptState(), URL_A, 'SAVE_JOB', NOW)
    expect(saved.savedUrls).toEqual([URL_A])
    expect(decideSavePromptView(input('SHOW_SAVE_JOB_PROMPT', { state: saved }))).toEqual({ kind: 'NONE' })
    expect(applySavePromptChoice(emptySavePromptState(), URL_A, 'VIEW_DETAILS', NOW).savedUrls).toEqual([])
  })
})

const JOB: SaveDetectedJobInput = {
  title: '  Backend Engineer  ',
  company: 'Acme',
  location: 'Pune',
  workMode: 'hybrid',
  employmentType: null,
  portalName: 'Greenhouse',
  portalId: 'greenhouse',
  pageType: 'JOB_DETAIL',
  canonicalUrl: URL_A,
  url: `${URL_A}?utm_source=mail`,
  requisitionId: null,
  description: 'Build things.',
  salaryRange: null,
  detectionConfidence: 91.6,
}

describe('save payload (Module 4.4 / 14)', () => {
  it('builds a saved-status payload with browser_detected source type and no status field', () => {
    const payload = buildSaveDetectedPayload(JOB)
    expect(payload).not.toBeNull()
    expect(payload).toMatchObject({
      title: 'Backend Engineer',
      company_name: 'Acme',
      portal_type: 'greenhouse',
      source_type: 'browser_detected',
      detection_confidence: 92,
      canonical_url: URL_A,
    })
    expect(payload).not.toHaveProperty('status')
  })

  it('returns null without a usable title', () => {
    expect(buildSaveDetectedPayload({ ...JOB, title: '   ' })).toBeNull()
    expect(buildSaveDetectedPayload({ ...JOB, title: null })).toBeNull()
  })

  it('clamps confidence and falls back to the page type when no portal id is known', () => {
    const payload = buildSaveDetectedPayload({ ...JOB, portalId: null, detectionConfidence: 400 })
    expect(payload?.portal_type).toBe('job_detail')
    expect(payload?.detection_confidence).toBe(100)
  })
})

describe('save prompt copy', () => {
  it('drops marketing titles and shows role, company, and facts', () => {
    expect(usableDetectedTitle('Search for your career at Acme.')).toBeNull()
    expect(usableDetectedTitle('Hello, j!')).toBeNull()
    expect(formatDetectedJobCopy({
      jobTitle: 'Software Engineer, Backend',
      companyName: 'Acme',
      jobLocation: 'Sunnyvale, CA',
      workMode: 'hybrid',
      employmentType: 'Full-time',
      salaryRange: null,
      portalName: 'Acme Careers',
    })).toMatchObject({
      kicker: 'Job found',
      headline: 'Software Engineer, Backend',
      company: 'Acme',
      facts: 'Sunnyvale, CA · hybrid · Full-time',
    })
  })
})
