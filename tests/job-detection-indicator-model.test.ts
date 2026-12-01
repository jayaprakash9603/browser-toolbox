// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import {
  advanceApplicationState,
  analyzeDocument,
  createInitialSession,
  emptySavePromptState,
} from '@/core/jobDetection'
import { buildJobDetectorIndicatorModel } from '@/core/jobDetection/indicatorModel'

const DESCRIPTION =
  'We are hiring a backend engineer to design reliable payment services, own on-call rotations and mentor engineers across the platform team in a hybrid setting. You will build APIs, review code, and partner with product and design on roadmap planning for the next two quarters.'

function jobDoc(): Document {
  const doc = document.implementation.createHTMLDocument('Software Engineer, Backend at Acme')
  const ld = doc.createElement('script')
  ld.type = 'application/ld+json'
  ld.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: 'Software Engineer, Backend',
    hiringOrganization: { '@type': 'Organization', name: 'Acme' },
    description: DESCRIPTION,
    employmentType: 'FULL_TIME',
    jobLocation: { '@type': 'Place', address: { addressLocality: 'Sunnyvale' } },
  })
  doc.head.appendChild(ld)
  doc.body.innerHTML = `<main><h1>Software Engineer, Backend</h1>
    <section><h2>Job Description</h2><p>${DESCRIPTION}</p></section>
    <button>Apply now</button></main>`
  return doc
}

function listingDoc(): Document {
  const doc = document.implementation.createHTMLDocument('Search for your career at Acme.')
  const cards = [1, 2, 3, 4]
    .map(
      (i) => `<article class="job-card">
        <a href="/careers/applications/jobs/results/${100 + i}-swe-${i}">Software Engineer ${i}</a>
        <span class="location">Sunnyvale</span>
      </article>`,
    )
    .join('')
  doc.body.innerHTML = `<h1>Search for your career at Acme.</h1><p>48 jobs found</p>
    <input type="search" name="q" />${cards}`
  return doc
}

function applicationsDashboardDoc(): Document {
  const doc = document.implementation.createHTMLDocument('Applications')
  doc.body.innerHTML = `
    <h1>Hello, j!</h1>
    <p>Help Acme get to know you. Your careers profile not only helps you apply to jobs quickly.</p>
    <button>View your Careers Profile</button>
    <h2>Applications</h2>
    <button>Submitted (1)</button>
    <button>Draft (0)</button>
    <button>Archive (3)</button>
    <article class="job-card">
      <h3>Software Engineer II, Platform - Bengaluru</h3>
      <span>Submitted</span>
    </article>`
  return doc
}

const opts = {
  showIndicator: true,
  promptOnWeakSignal: true,
  trackedApplicationId: null,
  weakPromptActive: false,
  queuedOffline: false,
  isTopFrame: true,
}

describe('in-page save toast', () => {
  it('does not show a save prompt on a careers search list', () => {
    const snap = analyzeDocument(listingDoc(), 'https://careers.acme.com/careers/applications/')
    const session = createInitialSession(snap)
    const model = buildJobDetectorIndicatorModel(session, snap, opts)
    expect(snap.classification).toBe('JOB_LISTING')
    expect(model.showSaveJob).toBeFalsy()
    if (model.visible) {
      expect(model.headline).toMatch(/Job list detected|Careers page detected/)
    }
  })

  it('shows Careers page detected on a company /careers path with search and nav', () => {
    const doc = document.implementation.createHTMLDocument('Careers | Acme')
    doc.body.innerHTML = `<nav>
        <a href="/careers">Careers</a><a href="/careers/locations">Locations</a><a href="/careers/teams">Teams</a>
      </nav>
      <main>
        <h1>Careers</h1>
        <form>
          <input placeholder="Job title or keyword" />
          <input placeholder="City or location" />
        </form>
      </main>`
    const snap = analyzeDocument(doc, 'https://www.acme.test/careers/')
    const session = createInitialSession(snap)
    const model = buildJobDetectorIndicatorModel(session, snap, opts)
    expect(snap.pageIdentity?.kind).toBe('CAREERS_LANDING')
    expect(snap.pageIdentity?.displayAllowed).toBe(true)
    expect(model.visible).toBe(true)
    expect(model.headline).toBe('Careers page detected')
    expect(model.showSaveJob).toBeFalsy()
  })

  it('shows Job list detected on an ATS list with job-detail links', () => {
    const doc = document.implementation.createHTMLDocument('Job List')
    const rows = [101, 102, 103, 104]
      .map((id) => `<li><a href="jobdetail.ftl?job=${id}">Software Engineer ${id}</a></li>`)
      .join('')
    doc.body.innerHTML = `<main>
        <h1>Search for jobs</h1>
        <p>24 jobs found</p>
        <form>
          <input placeholder="Keyword" name="keyword" />
          <input placeholder="Location" name="location" />
        </form>
        <ul>${rows}</ul>
      </main>`
    const snap = analyzeDocument(doc, 'https://company.taleo.net/careersection/ex/joblist.ftl')
    const session = createInitialSession(snap)
    const model = buildJobDetectorIndicatorModel(session, snap, opts)
    expect(snap.pageIdentity?.kind).toBe('JOB_LIST')
    expect(snap.pageIdentity?.displayAllowed).toBe(true)
    expect(model.visible).toBe(true)
    expect(model.headline).toBe('Job list detected')
    expect(model.showSaveJob).toBeFalsy()
  })

  it('does not show a save prompt on an applied-jobs dashboard', () => {
    const snap = analyzeDocument(applicationsDashboardDoc(), 'https://careers.acme.com/careers/applications/dashboard')
    const session = createInitialSession(snap)
    const model = buildJobDetectorIndicatorModel(session, snap, opts)
    expect(snap.pageDetection?.pageType).toBe('RECRUITMENT_NON_JOB')
    expect(snap.isCandidateJobPage).toBe(false)
    expect(model.visible).toBe(false)
    expect(model.showSaveJob).toBeFalsy()
  })

  it('shows the extracted role and company on a real job posting', () => {
    const snap = analyzeDocument(
      jobDoc(),
      'https://careers.acme.com/careers/applications/jobs/results/123456789012-software-engineer-backend',
    )
    const session = createInitialSession(snap)
    const model = buildJobDetectorIndicatorModel(session, snap, opts)
    expect(model.visible).toBe(true)
    expect(model.showSaveJob).toBe(true)
    expect(model.headline).toBe('Job detected · Software Engineer, Backend')
    expect(model.subtitle).toMatch(/Acme/)
    expect(model.detail).toMatch(/Sunnyvale/i)
  })

  it('does not show tracking on a social profile even when search and profile fields match', () => {
    const doc = document.implementation.createHTMLDocument('ada-lovelace · CodeHost')
    doc.body.innerHTML = `<main>
      <h1>Ada Lovelace ada-lovelace · she/her</h1>
      <p>3 followers · 7 following</p>
      <button>Edit profile</button>
      <form>
        <input type="search" aria-label="Search or jump to" name="q" value="jobs" />
        <label for="web">Website</label><input id="web" name="website" value="https://example.test" />
        <label for="city">Location</label><input id="city" name="city" value="Bengaluru" />
        <label for="gh">GitHub profile</label><input id="gh" name="github" value="ada" />
        <label for="email">Email</label><input id="email" type="email" value="ada@example.test" />
      </form>
    </main>`
    const snap = analyzeDocument(doc, 'https://codehost.example/ada-lovelace')
    const session = createInitialSession(snap)
    const after = advanceApplicationState(session, snap, { type: 'SNAPSHOT' })
    const model = buildJobDetectorIndicatorModel(after.session, snap, opts)
    expect(snap.classification).toBe('NOT_JOB_RELATED')
    expect(snap.confidence.intentConfidence).toBeLessThan(30)
    expect(snap.confidence.signals.jobTitle).toBe(false)
    expect(snap.confidence.signals.recognizedPortal).toBe(false)
    expect(model.visible).toBe(false)
    expect(model.headline).not.toMatch(/Tracking active/i)
  })

  it('hides the save toast when this posting URL is already saved', () => {
    const snap = analyzeDocument(
      jobDoc(),
      'https://careers.acme.com/careers/applications/jobs/results/123456789012-software-engineer-backend',
    )
    const session = createInitialSession(snap)
    const canonical = snap.portal.canonicalUrl || snap.url
    const model = buildJobDetectorIndicatorModel(session, snap, {
      ...opts,
      promptState: { ...emptySavePromptState(), savedUrls: [canonical] },
    })
    expect(model.visible).toBe(false)
    expect(model.showSaveJob).toBeFalsy()
  })

  it('disables save while posting and then shows saved copy', () => {
    const snap = analyzeDocument(
      jobDoc(),
      'https://careers.acme.com/careers/applications/jobs/results/123456789012-software-engineer-backend',
    )
    const session = createInitialSession(snap)
    const saving = buildJobDetectorIndicatorModel(session, snap, { ...opts, saveStatus: 'saving' })
    expect(saving.showSaveJob).toBe(true)
    expect(saving.saveStatus).toBe('saving')

    const saved = buildJobDetectorIndicatorModel(session, snap, { ...opts, saveStatus: 'saved' })
    expect(saved.showSaveJob).toBe(false)
    expect(saved.detail).toMatch(/Saved to Job Assistant/)
    expect(saved.tone).toBe('success')
  })
})
