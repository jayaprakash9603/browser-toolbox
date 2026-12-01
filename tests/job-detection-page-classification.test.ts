// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { analyzeDocument } from '@/core/jobDetection'

const DESCRIPTION =
  'We are hiring a backend engineer to design reliable payment services, own on-call rotations and mentor engineers across the platform team in a hybrid setting. You will build APIs, review code, and partner with product and design on roadmap planning for the next two quarters.'

interface JobFixture {
  location?: string
  identifier?: string
  withApply?: boolean
}

/** Builds a job-detail document with schema.org JobPosting data and an optional apply button. */
function jobDoc(title = 'Backend Engineer', fixture: JobFixture = {}): Document {
  const doc = document.implementation.createHTMLDocument(`${title} at Acme`)
  const posting: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title,
    hiringOrganization: { '@type': 'Organization', name: 'Acme' },
    description: DESCRIPTION,
    employmentType: 'FULL_TIME',
  }
  if (fixture.location) posting.jobLocation = { '@type': 'Place', address: { addressLocality: fixture.location } }
  if (fixture.identifier) posting.identifier = { value: fixture.identifier }
  const ld = doc.createElement('script')
  ld.type = 'application/ld+json'
  ld.textContent = JSON.stringify(posting)
  doc.head.appendChild(ld)
  doc.body.innerHTML = `<main><h1>${title}</h1><section><h2>Job Description</h2><p>${DESCRIPTION}</p></section>${
    fixture.withApply === false ? '' : '<button>Apply now</button>'
  }</main>`
  return doc
}

function listingDoc(): Document {
  const doc = document.implementation.createHTMLDocument('Jobs at Acme')
  const cards = [1, 2, 3, 4]
    .map(
      (i) => `<article class="job-card">
        <a href="/jobs/${500 + i}">Software Engineer ${i}</a>
        <span class="location">Bengaluru</span>
      </article>`,
    )
    .join('')
  doc.body.innerHTML = `<h1>Jobs at Acme</h1><p>48 jobs found</p>
    <select name="department"><option>Engineering</option></select>
    <input type="search" name="keywords" />${cards}`
  return doc
}

describe('Module 24 page classification', () => {
  it('multiple job cards on a search page classify as a listing, never a save prompt', () => {
    const snap = analyzeDocument(listingDoc(), 'https://jobs.acme.com/jobs?q=engineer')
    expect(snap.pageDetection?.pageType).toBe('JOB_LISTING')
    expect(snap.pageDetection?.popupAction).toBe('SHOW_LISTING_NOTICE')
    expect(snap.classification).toBe('JOB_LISTING')
  })

  it('a company careers search hub is a job list, never a save prompt', () => {
    const doc = document.implementation.createHTMLDocument('Search for your career at Acme.')
    const cards = [1, 2, 3, 4]
      .map(
        (i) => `<li class="job-card">
          <a href="/careers/applications/jobs/results/${100000000000 + i}-software-engineer-${i}">Software Engineer ${i}</a>
          <span class="location">Sunnyvale</span>
        </li>`,
      )
      .join('')
    doc.body.innerHTML = `<h1>Search for your career at Acme.</h1>
      <p>48 jobs found</p>
      <input type="search" name="q" placeholder="Search jobs" />
      <ul>${cards}</ul>`
    const snap = analyzeDocument(doc, 'https://careers.acme.com/careers/applications/')
    expect(snap.pageDetection?.pageType).toBe('JOB_LISTING')
    expect(snap.pageDetection?.popupAction).not.toBe('SHOW_SAVE_JOB_PROMPT')
    expect(snap.classification).toBe('JOB_LISTING')
    expect(snap.job.jobTitle).toBeNull()
  })

  it('a job-results listing with several JSON-LD postings is not a single posting', () => {
    const doc = document.implementation.createHTMLDocument('Jobs at Acme')
    const postings = [1, 2, 3].map((i) => ({
      '@type': 'JobPosting',
      title: `Software Engineer ${i}`,
      hiringOrganization: { name: 'Acme' },
    }))
    const ld = doc.createElement('script')
    ld.type = 'application/ld+json'
    ld.textContent = JSON.stringify(postings)
    doc.head.appendChild(ld)
    doc.body.innerHTML = `<p>24 jobs found</p>
      <article class="job-card"><a href="/careers/applications/jobs/results/111-swe-1">Software Engineer 1</a></article>
      <article class="job-card"><a href="/careers/applications/jobs/results/222-swe-2">Software Engineer 2</a></article>
      <article class="job-card"><a href="/careers/applications/jobs/results/333-swe-3">Software Engineer 3</a></article>`
    const snap = analyzeDocument(doc, 'https://careers.acme.com/careers/applications/jobs/results/')
    expect(snap.pageDetection?.pageType).toBe('JOB_LISTING')
    expect(snap.pageDetection?.popupAction).toBe('SHOW_LISTING_NOTICE')
  })

  it('a careers job posting URL is a detail with a save prompt', () => {
    const snap = analyzeDocument(
      jobDoc('Software Engineer, Backend', { location: 'Sunnyvale', identifier: '123456789012' }),
      'https://careers.acme.com/careers/applications/jobs/results/123456789012-software-engineer-backend',
    )
    expect(snap.pageDetection?.pageType).toBe('JOB_DETAIL')
    expect(snap.pageDetection?.popupAction).toBe('SHOW_SAVE_JOB_PROMPT')
    expect(snap.job.jobTitle).toBe('Software Engineer, Backend')
  })

  it('an applications dashboard with one applied role is not a job posting', () => {
    const doc = document.implementation.createHTMLDocument('Applications')
    doc.body.innerHTML = `
      <h1>Hello, j!</h1>
      <p>Help Acme get to know you. Your careers profile not only helps you apply to jobs quickly but also helps our recruiting team know what type of jobs you are looking for.</p>
      <button>View your Careers Profile</button>
      <h2>Applications</h2>
      <nav>
        <button>Submitted (1)</button>
        <button>Draft (0)</button>
        <button>Archive (3)</button>
      </nav>
      <article class="job-card">
        <h3>Software Engineer II, Platform - Bengaluru</h3>
        <p>Updated 2 minutes ago</p>
        <span>Submitted</span>
      </article>`
    const urls = [
      'https://careers.acme.com/careers/applications/dashboard',
      'https://www.example.com/about/careers/applications/dashboard',
      'https://jobs.example.org/my-applications',
    ]
    for (const url of urls) {
      const snap = analyzeDocument(doc, url)
      expect(snap.pageDetection?.pageType, url).toBe('RECRUITMENT_NON_JOB')
      expect(snap.pageDetection?.popupAction, url).toBe('NONE')
      expect(snap.classification, url).toBe('NOT_JOB_RELATED')
      expect(snap.isCandidateJobPage, url).toBe(false)
    }
  })

  it('treats a generic apply/review URL as an application review, not a posting to save', () => {
    const doc = document.implementation.createHTMLDocument('Review your application')
    doc.body.innerHTML = `
      <p>I consent to the processing of my information.</p>
      <button>Cancel</button>
      <button>Back</button>
      <button>Apply</button>`
    const snap = analyzeDocument(
      doc,
      'https://careers.acme.com/about/careers/applications/apply/abc-123/review',
    )
    expect(snap.classification).toBe('APPLICATION_REVIEW')
    expect(snap.isCandidateJobPage).toBe(true)
    expect(snap.pageDetection?.popupAction).toBe('NONE')
  })

  it('one complete job classifies as a detail with a save prompt', () => {
    const snap = analyzeDocument(jobDoc('Backend Engineer', { location: 'Bengaluru', identifier: 'REQ-1' }), 'https://jobs.lever.co/acme/abc-123')
    expect(snap.pageDetection?.pageType).toBe('JOB_DETAIL')
    expect(snap.pageDetection?.popupAction).toBe('SHOW_SAVE_JOB_PROMPT')
  })

  it('job page without a location is still a detail page', () => {
    const snap = analyzeDocument(jobDoc('Backend Engineer', { identifier: 'REQ-2' }), 'https://jobs.lever.co/acme/abc-124')
    expect(snap.pageDetection?.pageType).toBe('JOB_DETAIL')
  })

  it('job page without an identifier is still a detail page', () => {
    const snap = analyzeDocument(jobDoc('Backend Engineer', { location: 'Pune' }), 'https://jobs.lever.co/acme/backend-engineer')
    expect(snap.pageDetection?.pageType).toBe('JOB_DETAIL')
  })

  it('job page on a custom, non-ATS URL is detected through apply action and description', () => {
    const snap = analyzeDocument(jobDoc('Platform Engineer'), 'https://nebula-systems.example/team/platform-404')
    expect(snap.pageDetection?.pageType).toBe('JOB_DETAIL')
  })

  it('query-identified job detail (viewjob?jobId=) is detected', () => {
    const snap = analyzeDocument(jobDoc('Data Analyst'), 'https://careers.acme.com/viewjob?jobId=99')
    expect(snap.pageDetection?.pageType).toBe('JOB_DETAIL')
  })

  it('a job title without description or apply action is never a detail page', () => {
    const doc = document.implementation.createHTMLDocument('Careers')
    doc.body.innerHTML = '<main><h1>Senior Engineer</h1></main>'
    const snap = analyzeDocument(doc, 'https://careers.acme.com/careers/senior-engineer')
    expect(snap.pageDetection?.pageType).not.toBe('JOB_DETAIL')
    expect(snap.pageDetection?.popupAction).toBe('NONE')
  })

  it('an embedded ATS listing on a company careers page is a recruitment portal, not a listing with cards', () => {
    const doc = document.implementation.createHTMLDocument('Careers at Acme')
    doc.body.innerHTML = `<h1>Careers at Acme</h1><p>Explore open roles below.</p>
      <iframe src="https://boards.greenhouse.io/embed/job_board?for=acme"></iframe>`
    const snap = analyzeDocument(doc, 'https://acme.com/careers')
    expect(snap.pageDetection?.pageType).toBe('RECRUITMENT_PORTAL')
    expect(snap.pageDetection?.popupAction).toBe('NONE')
    expect(snap.pageDetection?.positiveSignals).toContain('portal:exactAtsHost')
  })

  it('empty search results are reported without a save prompt', () => {
    const doc = document.implementation.createHTMLDocument('Jobs')
    doc.body.innerHTML = '<h1>Jobs</h1><p>No matching jobs found for your search.</p><input type="search" name="keywords">'
    const snap = analyzeDocument(doc, 'https://jobs.acme.com/jobs?q=zzz')
    expect(snap.pageDetection?.pageType).toBe('JOB_LISTING_EMPTY')
    expect(snap.pageDetection?.popupAction).toBe('NONE')
  })

  it('dynamic render: an empty shell is not a job, and the same DOM after rendering is a detail', () => {
    const doc = document.implementation.createHTMLDocument('Loading')
    doc.body.innerHTML = '<div id="app"></div>'
    const url = 'https://careers.acme.com/jobs/77'
    expect(analyzeDocument(doc, url).pageDetection?.pageType).not.toBe('JOB_DETAIL')

    // Client-side render completes into the same document.
    const rendered = jobDoc('Site Reliability Engineer')
    doc.head.innerHTML = rendered.head.innerHTML
    doc.body.innerHTML = rendered.body.innerHTML
    expect(analyzeDocument(doc, url).pageDetection?.pageType).toBe('JOB_DETAIL')
  })

  it('SPA navigation: the same document classifies differently after the route changes', () => {
    const doc = listingDoc()
    const listing = analyzeDocument(doc, 'https://jobs.acme.com/jobs?q=engineer')
    expect(listing.pageDetection?.pageType).toBe('JOB_LISTING')

    const detailDoc = jobDoc('Backend Engineer', { location: 'Bengaluru', identifier: 'REQ-9' })
    doc.head.innerHTML = detailDoc.head.innerHTML
    doc.body.innerHTML = detailDoc.body.innerHTML
    const detail = analyzeDocument(doc, 'https://jobs.acme.com/jobs/501')
    expect(detail.pageDetection?.pageType).toBe('JOB_DETAIL')
    expect(detail.pageDetection?.popupAction).toBe('SHOW_SAVE_JOB_PROMPT')
  })

  it('a job-less page with a recruitment word in the title is not a job detail', () => {
    const doc = document.implementation.createHTMLDocument('Our Careers Blog')
    doc.body.innerHTML = '<h1>Our Careers Blog</h1><p>Read our latest thoughts on hiring and culture.</p>'
    const snap = analyzeDocument(doc, 'https://acme.com/blog/hiring-culture')
    expect(snap.pageDetection?.popupAction).toBe('NONE')
  })
})
