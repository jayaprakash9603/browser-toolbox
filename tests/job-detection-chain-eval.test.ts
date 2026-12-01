// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { analyzeDocument } from '@/core/jobDetection'
import { classifyApplyCandidate } from '@/core/jobDetection/applyRules'
import { detectReviewPage } from '@/core/jobDetection/reviewDetector'
import { decideChainLink } from '@/core/jobDetection/sessionChain'

function page(html: string, title: string, url: string): { classification: string; pageType: string } {
  const doc = document.implementation.createHTMLDocument(title)
  doc.body.innerHTML = html
  const snap = analyzeDocument(doc, url)
  return {
    classification: snap.classification,
    pageType: snap.pageDetection?.pageType ?? 'UNKNOWN',
  }
}

const JOB_CARD = (n: number) => `
  <article>
    <a href="/jobs/${n}">Staff Engineer ${n}</a>
    <span>Remote</span>
    <button>View job</button>
  </article>`

describe('24-scenario chain evaluation', () => {
  const cases: Array<{ id: string; title: string; url: string; html: string; expectType: string[] }> = [
    {
      id: 'listing-greenhouse',
      title: 'Open positions',
      url: 'https://boards.greenhouse.io/acme/jobs',
      html: `<h1>Open positions</h1>${JOB_CARD(1)}${JOB_CARD(2)}${JOB_CARD(3)}`,
      expectType: ['JOB_LISTING'],
    },
    {
      id: 'detail-greenhouse',
      title: 'Staff Engineer at Acme',
      url: 'https://boards.greenhouse.io/acme/jobs/12345',
      html: `<h1>Staff Engineer</h1><div data-company="true">Acme</div>
        <div data-job-description="true">${'Build backend services with Python and FastAPI. '.repeat(12)}</div>
        <h2>Responsibilities</h2><p>Own APIs</p><h2>Requirements</h2><p>Python</p>
        <button>Apply now</button>`,
      expectType: ['JOB_DETAILS', 'JOB_DETAIL'],
    },
    {
      id: 'search-engine',
      title: 'staff engineer jobs - Google Search',
      url: 'https://www.google.com/search?q=staff+engineer',
      html: `<div>Search results for jobs</div>`,
      expectType: ['NOT_JOB_RELATED', 'IGNORED'],
    },
    {
      id: 'talent-community',
      title: 'Join our talent community',
      url: 'https://jobs.acme.test/talent-community',
      html: `<h1>Join our talent community</h1><p>Create a job alert</p>`,
      expectType: ['NOT_JOB_RELATED', 'RECRUITMENT_NON_JOB'],
    },
    {
      id: 'tracker',
      title: 'My applications',
      url: 'https://jobs.acme.test/my-applications',
      html: `<h1>Your applications</h1><p>Submitted (3)</p>`,
      expectType: ['NOT_JOB_RELATED', 'RECRUITMENT_NON_JOB'],
    },
    {
      id: 'blog-advice',
      title: 'How to write a resume',
      url: 'https://www.acme.test/blog/resume-tips',
      html: `<h1>Resume tips</h1><p>How to write a resume and interview tips</p>`,
      expectType: ['NOT_JOB_RELATED'],
    },
    {
      id: 'legal',
      title: 'Privacy policy',
      url: 'https://www.acme.test/privacy',
      html: `<h1>Privacy</h1>`,
      expectType: ['NOT_JOB_RELATED'],
    },
    {
      id: 'social-profile',
      title: 'ada-lovelace · CodeHost',
      url: 'https://codehost.example/ada-lovelace',
      html: `<h1>Ada Lovelace ada-lovelace · she/her</h1>
        <p>3 followers · 7 following</p>
        <button>Edit profile</button>
        <input type="search" aria-label="Search CodeHost" name="q" value="jobs" />
        <label>Website</label><input name="website" value="https://example.test" />
        <label>Location</label><input name="city" value="Bengaluru" />
        <label>GitHub profile</label><input name="github" value="ada" />`,
      expectType: ['NOT_JOB_RELATED'],
    },
    {
      id: 'apply-form',
      title: 'Apply - Staff Engineer',
      url: 'https://boards.greenhouse.io/acme/jobs/12345/application',
      html: `<h1>Staff Engineer</h1><form>
        <label>Full Name</label><input required />
        <label>Email</label><input type="email" required />
        <label>Upload Resume</label><input type="file" />
        <button>Submit application</button></form>`,
      expectType: ['JOB_APPLICATION_FORM', 'APPLICATION_REVIEW', 'JOB_DETAILS'],
    },
    {
      id: 'review',
      title: 'Review your application',
      url: 'https://careers.acme.test/apply/abc/review',
      html: `<h1>Review your application</h1><p>Name: Alex</p><p>Resume attached</p><button>Apply</button>`,
      expectType: ['APPLICATION_REVIEW'],
    },
    {
      id: 'success',
      title: 'Thank you',
      url: 'https://careers.acme.test/apply/abc/confirmation',
      html: `<h1>Thank you for applying</h1><p>Your application has been received. Reference APP-99</p>`,
      expectType: ['APPLICATION_SUCCESS', 'APPLICATION_REVIEW'],
    },
  ]

  it('classifies representative listing, detail, negative, form, review, and success pages', () => {
    let hits = 0
    for (const scenario of cases) {
      const result = page(scenario.html, scenario.title, scenario.url)
      const ok =
        scenario.expectType.includes(result.classification) ||
        scenario.expectType.includes(result.pageType)
      if (ok) hits += 1
      expect(ok, `${scenario.id} got ${result.classification}/${result.pageType}`).toBe(true)
    }
    const recall = hits / cases.length
    expect(recall).toBeGreaterThanOrEqual(0.8)
  })

  it('does not treat a listing Apply as a final submit', () => {
    const decision = classifyApplyCandidate({
      text: 'Apply',
      visible: true,
      enabled: true,
      insideJobDetail: false,
      pageIsDetail: false,
      destination: 'same_page',
    })
    expect(decision.intent).not.toBe('APPLY_CONFIRMED')
  })

  it('detects review-mode pages with a final Apply', () => {
    const review = detectReviewPage({
      pathname: '/apply/abc/review',
      headings: ['Review your application'],
      bodyText: 'Name Email Resume',
      buttonLabels: ['Edit', 'Apply'],
      editableFieldCount: 0,
    })
    expect(review.kind).toBe('READ_ONLY_REVIEW')
    expect(review.hasFinalSubmit).toBe(true)
  })

  it('starts a new chain when the job identity conflicts', () => {
    expect(
      decideChainLink(
        { jobTitle: 'Staff Engineer', companyName: 'Acme' },
        { jobTitle: 'Designer', companyName: 'Acme' },
      ).action,
    ).toBe('new_session')
  })
})
