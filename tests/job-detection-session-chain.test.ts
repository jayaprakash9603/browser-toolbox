import { describe, expect, it } from 'vitest'

import { decideChainLink } from '@/core/jobDetection/sessionChain'
import {
  composeExplainableResult,
  jobDetailHits,
  listingHits,
  scoreDimension,
} from '@/core/jobDetection/confidenceEngine'
import { createInitialSession } from '@/core/jobDetection/stateMachine'
import { analyzeDocument } from '@/core/jobDetection'
import {
  readTabSession,
  removeTabSession,
  writeTabSession,
  type TabSessionMap,
} from '@/core/jobDetection/sessionPersistence'

function makeDoc(html: string, title = 'Staff Engineer at Acme'): Document {
  const doc = document.implementation.createHTMLDocument(title)
  doc.body.innerHTML = html
  return doc
}

describe('session chain mismatch guard', () => {
  it('keeps the same session for matching requisition ids', () => {
    const decision = decideChainLink(
      { jobTitle: 'Staff Engineer', companyName: 'Acme', requisitionId: 'REQ-1' },
      { jobTitle: 'Staff Engineer', companyName: 'Acme', requisitionId: 'REQ-1' },
    )
    expect(decision).toEqual({ action: 'same_session', reason: 'shared_requisition' })
  })

  it('starts a new session when requisition ids conflict', () => {
    const decision = decideChainLink(
      { jobTitle: 'Staff Engineer', companyName: 'Acme', requisitionId: 'REQ-1' },
      { jobTitle: 'Staff Engineer', companyName: 'Acme', requisitionId: 'REQ-2' },
    )
    expect(decision.action).toBe('new_session')
  })

  it('starts a new session when titles differ at the same company', () => {
    const decision = decideChainLink(
      { jobTitle: 'Staff Engineer', companyName: 'Acme' },
      { jobTitle: 'Product Designer', companyName: 'Acme' },
    )
    expect(decision).toEqual({ action: 'new_session', reason: 'conflicting_identity' })
  })

  it('links a weak ATS login page onto the existing job session', () => {
    const decision = decideChainLink(
      { jobTitle: 'Staff Engineer', companyName: 'Acme', canonicalUrl: 'https://jobs.acme.test/jobs/1' },
      { jobTitle: null, companyName: null, canonicalUrl: 'https://apply.workable.test/login' },
    )
    expect(decision.action).toBe('same_session')
  })
})

describe('explainable confidence engine', () => {
  it('caps keyword-only listing evidence below 100', () => {
    const hits = listingHits({
      careersOrAtsUrl: true,
      repeatedJobCards: true,
      cardCount: 8,
      jobTitles: true,
      jobLinks: true,
      locationOrDepartment: true,
      listingHeadingOrFilters: true,
      applyOrViewActions: true,
    })
    const scored = scoreDimension({ dimension: 'job_listing', hits })
    expect(scored.confidence).toBeLessThanOrEqual(99)
    expect(scored.decision).toBe('confirmed')
    expect(scored.evidence.length).toBeGreaterThan(3)
  })

  it('does not double-count evidence from the same group', () => {
    const scored = scoreDimension({
      dimension: 'job_details',
      hits: [
        { id: 'a', group: 'valid_title', label: 'Title from h1', points: 20 },
        { id: 'b', group: 'valid_title', label: 'Title from schema', points: 20 },
        { id: 'c', group: 'company', label: 'Company', points: 10 },
      ],
    })
    expect(scored.evidence).toEqual(['Title from h1', 'Company'])
  })

  it('composes a result with independent dimensions', () => {
    const listing = scoreDimension({ dimension: 'job_listing', hits: listingHits({ careersOrAtsUrl: true }) })
    const details = scoreDimension({
      dimension: 'job_details',
      hits: jobDetailHits({ validTitle: true, jobDescription: true, company: true }),
    })
    const result = composeExplainableResult({
      pageType: 'JOB_DETAIL',
      jobSessionId: 'jas_1',
      previousStage: 'JOB_LISTING',
      primary: 'job_details',
      dimensions: { job_listing: listing, job_details: details },
    })
    expect(result.nextExpectedStage).toBe('JOB_DETAILS')
    expect(result.jobIdentityConfidence).toBe(details.confidence)
    expect(result.dimensions.application_form.confidence).toBe(0)
  })
})

describe('per-tab session map', () => {
  it('never returns another tab session, even on the same host', () => {
    const snap = analyzeDocument(
      makeDoc(`<main><h1>Staff Engineer</h1><div data-company="true">Acme</div>
        <div data-job-description="true">${'Build backend services with Python and FastAPI. '.repeat(8)}</div></main>`),
      'https://boards.greenhouse.io/acme/jobs/12345',
    )
    const tabA = { ...createInitialSession(snap, 1000, 'jas_tab_a'), tabId: 11 }
    const tabB = { ...createInitialSession(snap, 2000, 'jas_tab_b'), tabId: 22 }
    let map: TabSessionMap = {}
    map = writeTabSession(map, 11, tabA)
    map = writeTabSession(map, 22, tabB)
    expect(readTabSession(map, 11)?.sessionId).toBe('jas_tab_a')
    expect(readTabSession(map, 22)?.sessionId).toBe('jas_tab_b')
    expect(readTabSession(map, 11)?.sessionId).not.toBe(readTabSession(map, 22)?.sessionId)
    map = removeTabSession(map, 11)
    expect(readTabSession(map, 11)).toBeNull()
    expect(readTabSession(map, 22)?.sessionId).toBe('jas_tab_b')
  })
})

describe('session chain fields on the progress machine', () => {
  it('records chainStage and redirect urls', () => {
    const doc = makeDoc(`
      <main>
        <h1>Staff Engineer</h1>
        <div data-company="true">Acme Corp</div>
        <div data-job-description="true">Build backend distributed services with Python and FastAPI for millions of users.</div>
      </main>
    `)
    const snap = analyzeDocument(doc, 'https://boards.greenhouse.io/acme/jobs/12345')
    const session = createInitialSession(snap, 1000)
    expect(session.chainStage).toBeTruthy()
    expect(session.redirectUrls).toContain('https://boards.greenhouse.io/acme/jobs/12345')
  })
})
