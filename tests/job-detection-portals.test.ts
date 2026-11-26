// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import {
  analyzeDocument,
  canonicalizeJobUrl,
  matchJobPortal,
} from '@/core/jobDetection'

function makeDoc(html: string, title = ''): Document {
  const doc = document.implementation.createHTMLDocument(title)
  doc.body.innerHTML = html
  return doc
}

describe('job portal & page detection', () => {
  it('recognizes major job boards and ATS platforms and strips tracking params', () => {
    const linkedin = matchJobPortal(
      'https://www.linkedin.com/jobs/view/3981234567/?utm_source=email&trk=foo&refId=abc',
    )
    expect(linkedin.matched).toBe(true)
    expect(linkedin.portalId).toBe('linkedin')
    expect(linkedin.canonicalUrl).toBe('https://linkedin.com/jobs/view/3981234567'.replace('https://linkedin', 'https://www.linkedin'))

    expect(matchJobPortal('https://www.naukri.com/job-listings-senior-engineer-123').portalId).toBe('naukri')
    expect(matchJobPortal('https://in.indeed.com/viewjob?jk=abc12345').portalId).toBe('indeed')
    expect(matchJobPortal('https://acme.wd5.myworkdayjobs.com/en-US/External/job/Backend/JR-102').isAts).toBe(true)
    expect(matchJobPortal('https://boards.greenhouse.io/stripe/jobs/554433').portalId).toBe('greenhouse')
    expect(matchJobPortal('https://jobs.lever.co/figma/a1b2c3d4').portalId).toBe('lever')
    expect(matchJobPortal('https://jobs.ashbyhq.com/linear/1234').portalId).toBe('ashby')
    expect(matchJobPortal('https://careers.acme-labs.io/open-positions/staff-eng').isCareerPath).toBe(true)
    expect(canonicalizeJobUrl('https://jobs.lever.co/acme/123/?utm_campaign=x&lever-source=li')).toBe(
      'https://jobs.lever.co/acme/123',
    )
  })

  it('supports custom user-configured portal patterns', () => {
    const custom = matchJobPortal('https://talent.internal-corp.dev/openings/42', [
      { id: 'internal', name: 'Internal Corp', hostPattern: 'talent\\.internal-corp\\.dev$' },
    ])
    expect(custom.matched).toBe(true)
    expect(custom.portalName).toBe('Internal Corp')
    expect(custom.isKnownPortal).toBe(true)
  })

  it('extracts JSON-LD JobPosting metadata on LinkedIn and company career pages', () => {
    const doc = makeDoc(
      `<main>
        <h1 class="top-card-layout__title">Senior Backend Engineer</h1>
        <button>Easy Apply</button>
        <section><h2>Job Description</h2><p>Build distributed Python and FastAPI microservices at scale for global financial systems with high availability.</p></section>
      </main>`,
      'Senior Backend Engineer at Stripe | LinkedIn',
    )
    const ld = doc.createElement('script')
    ld.type = 'application/ld+json'
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      title: 'Senior Backend Engineer',
      hiringOrganization: { '@type': 'Organization', name: 'Stripe', sameAs: 'https://stripe.com' },
      jobLocation: {
        '@type': 'Place',
        address: { addressLocality: 'Bengaluru', addressCountry: 'IN' },
      },
      jobLocationType: 'TELECOMMUTE',
      employmentType: 'FULL_TIME',
      identifier: { value: 'REQ-9981' },
      description:
        '<p>We are hiring a Senior Backend Engineer with 5+ years of Python, FastAPI, PostgreSQL and cloud architecture experience to build resilient payment rails.</p>',
    })
    doc.head.appendChild(ld)

    const result = analyzeDocument(doc, 'https://www.linkedin.com/jobs/view/3981234567')
    expect(result.classification).toBe('JOB_DETAILS')
    expect(result.job.jobTitle).toBe('Senior Backend Engineer')
    expect(result.job.companyName).toBe('Stripe')
    expect(result.job.companyDomain).toBe('stripe.com')
    expect(result.job.jobLocation).toBe('Bengaluru, IN')
    expect(result.job.workMode).toBe('remote')
    expect(result.job.jobId).toBe('REQ-9981')
    expect(result.confidence.jobIdentityConfidence).toBeGreaterThanOrEqual(80)
  })

  it('detects unknown non-career URL websites via DOM, form, resume and semantic indicators', () => {
    const doc = makeDoc(
      `<main>
        <h1>Platform Infrastructure Engineer</h1>
        <p>Requisition ID: PLAT-404</p>
        <section>
          <h2>Job Description & Responsibilities</h2>
          <p>Design reliable infrastructure, manage Kubernetes clusters, and collaborate with product engineering teams across multiple regions with strong observability.</p>
        </section>
        <form>
          <label for="fn">Full Name *</label><input id="fn" required />
          <label for="em">Email *</label><input id="em" type="email" required />
          <label for="res">Upload Resume (PDF/DOCX)</label><input id="res" type="file" accept=".pdf,.docx" />
          <button type="submit">Submit Application</button>
        </form>
      </main>`,
      'Platform Infrastructure Engineer - Nebula Systems',
    )

    const result = analyzeDocument(doc, 'https://nebula-systems.example/team/platform-404')
    expect(result.isCandidateJobPage).toBe(true)
    expect(result.classification).toBe('JOB_APPLICATION_FORM')
    expect(result.form.hasApplicationForm).toBe(true)
    expect(result.form.resume.detected).toBe(true)
    expect(result.job.requisitionId).toBe('PLAT-404')
  })

  it('classifies normal non-job websites as NOT_JOB_RELATED without false positives', () => {
    const doc = makeDoc(
      `<main>
        <h1>10 Best Sourdough Bread Recipes</h1>
        <p>Mix flour, water, salt, and starter. Bake at 450F until golden brown.</p>
        <form>
          <label for="q">Search recipes</label><input id="q" type="search" />
          <button type="submit">Search</button>
        </form>
      </main>`,
      'Artisan Baking Blog',
    )
    const result = analyzeDocument(doc, 'https://bakingblog.example/recipes/sourdough')
    expect(result.classification).toBe('NOT_JOB_RELATED')
    expect(result.isCandidateJobPage).toBe(false)
    expect(result.confidence.overallScore).toBeLessThan(30)
  })
})
