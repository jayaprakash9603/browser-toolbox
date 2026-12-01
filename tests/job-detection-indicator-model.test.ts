// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { analyzeDocument, createInitialSession } from '@/core/jobDetection'
import { buildJobDetectorIndicatorModel } from '@/core/jobDetection/indicatorModel'

const DESCRIPTION =
  'We are hiring a backend engineer to design reliable payment services, own on-call rotations and mentor engineers across the platform team in a hybrid setting. You will build APIs, review code, and partner with product and design on roadmap planning for the next two quarters.'

function jobDoc(): Document {
  const doc = document.implementation.createHTMLDocument('Software Engineer, Backend at Google')
  const ld = doc.createElement('script')
  ld.type = 'application/ld+json'
  ld.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: 'Software Engineer, Backend',
    hiringOrganization: { '@type': 'Organization', name: 'Google' },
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
  const doc = document.implementation.createHTMLDocument('Search for your career at Google. - Google.')
  const cards = [1, 2, 3, 4]
    .map(
      (i) => `<article class="job-card">
        <a href="/about/careers/applications/jobs/results/${100 + i}-swe-${i}">Software Engineer ${i}</a>
        <span class="location">Sunnyvale</span>
      </article>`,
    )
    .join('')
  doc.body.innerHTML = `<h1>Search for your career at Google.</h1><p>48 jobs found</p>
    <input type="search" name="q" />${cards}`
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
  it('does not show a save prompt on the Google Careers applications list', () => {
    const snap = analyzeDocument(listingDoc(), 'https://www.google.com/about/careers/applications/')
    const session = createInitialSession(snap)
    const model = buildJobDetectorIndicatorModel(session, snap, opts)
    expect(snap.classification).toBe('JOB_LISTING')
    expect(model.visible).toBe(false)
    expect(model.showSaveJob).toBeFalsy()
  })

  it('shows the extracted role and company on a real job posting', () => {
    const snap = analyzeDocument(
      jobDoc(),
      'https://www.google.com/about/careers/applications/jobs/results/123456789012-software-engineer-backend',
    )
    const session = createInitialSession(snap)
    const model = buildJobDetectorIndicatorModel(session, snap, opts)
    expect(model.visible).toBe(true)
    expect(model.showSaveJob).toBe(true)
    expect(model.headline).toBe('Software Engineer, Backend')
    expect(model.subtitle).toMatch(/Google/)
    expect(model.detail).toMatch(/Sunnyvale/i)
  })

  it('disables save while posting and then shows saved copy', () => {
    const snap = analyzeDocument(
      jobDoc(),
      'https://www.google.com/about/careers/applications/jobs/results/123456789012-software-engineer-backend',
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
