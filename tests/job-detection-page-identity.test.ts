// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import {
  identifyPage,
  IDENTITY_DISPLAY_THRESHOLD,
  IDENTITY_INFO_THRESHOLD,
  type PageIdentityInput,
} from '@/core/jobDetection/pageIdentity'
import { detectPageIdentity } from '@/core/jobDetection/pageIdentityDom'
import { matchKnownCareerSite } from '@/core/jobDetection/knownCareerSites'

function base(overrides: Partial<PageIdentityInput> = {}): PageIdentityInput {
  return {
    url: 'https://example.test/',
    restricted: false,
    hasCaptcha: false,
    title: 'Example',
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
    ...overrides,
  }
}

describe('careers landing pages', () => {
  it('displays for a careers host with a job keyword and location search (the Microsoft home case)', () => {
    const result = identifyPage(
      base({
        url: 'https://careers.microsoft.com/v2/global/en/home.html',
        hostLooksCareers: true,
        title: 'Home | Microsoft Careers',
        headings: ['Win and thrive together'],
        searchFormWithJobAndLocation: true,
        careerNavLinkCount: 5,
      }),
    )
    expect(result.kind).toBe('CAREERS_LANDING')
    expect(result.score).toBeGreaterThanOrEqual(IDENTITY_DISPLAY_THRESHOLD)
    expect(result.displayAllowed).toBe(true)
  })

  it('does not display for a careers host with a generic search box and no location field', () => {
    const result = identifyPage(
      base({ hostLooksCareers: true, title: 'Careers', headings: ['Careers'], careerNavLinkCount: 4 }),
    )
    expect(result.displayAllowed).toBe(false)
  })

  it('displays for a /careers path with heading and careers navigation (no careers subdomain)', () => {
    const result = identifyPage(
      base({
        url: 'https://www.acme.test/careers/',
        pathLooksCareers: true,
        title: 'Careers | Acme',
        headings: ['Careers'],
        careerNavLinkCount: 4,
      }),
    )
    expect(result.kind).toBe('CAREERS_LANDING')
    expect(result.displayAllowed).toBe(true)
  })

  it('never displays on a hostname or path match alone', () => {
    const hostOnly = identifyPage(base({ hostLooksCareers: true }))
    const pathOnly = identifyPage(base({ pathLooksCareers: true, title: 'Careers' }))
    expect(hostOnly.displayAllowed).toBe(false)
    expect(pathOnly.displayAllowed).toBe(false)
  })

  it('a known career site with no content cannot display', () => {
    const result = identifyPage(base({ knownCareerSite: true, title: 'Careers' }))
    expect(result.displayAllowed).toBe(false)
  })
})

describe('job list pages', () => {
  it('displays a list with many job links, a result count and filters (the Apple search case)', () => {
    const result = identifyPage(
      base({
        url: 'https://jobs.apple.com/en-in/search',
        hostLooksCareers: true,
        pathLooksCareers: true,
        title: 'Search Jobs - India - Jobs at Apple (IN)',
        distinctJobLinks: 20,
        resultCountText: true,
        filterControlCount: 3,
        // A keyword and location search adds the content evidence needed for the 70 prompt band.
        searchFormWithJobAndLocation: true,
      }),
    )
    expect(result.kind).toBe('JOB_LIST')
    expect(result.score).toBeGreaterThanOrEqual(IDENTITY_DISPLAY_THRESHOLD)
    expect(result.displayAllowed).toBe(true)
  })

  it('a short list with no result count or filters stays below the threshold', () => {
    const result = identifyPage(
      base({ hostLooksCareers: true, title: 'Jobs in India', distinctJobLinks: 3 }),
    )
    expect(result.kind).toBe('JOB_LIST')
    expect(result.displayAllowed).toBe(false)
  })

  it('two job links alone are not a list', () => {
    const result = identifyPage(base({ distinctJobLinks: 2, title: 'Blog' }))
    expect(result.kind).not.toBe('JOB_LIST')
  })
})

describe('single job detail pages', () => {
  it('detail gate passes with a valid JobPosting that matches the title and an apply control', () => {
    const result = identifyPage(
      base({
        url: 'https://apply.careers.microsoft.com/careers/job/1970393557106306',
        pathLooksCareers: true,
        hostLooksCareers: true,
        title: 'Software Engineer 2 | Microsoft Careers',
        headings: ['Single Position'],
        validJobPostingCount: 1,
        jobPostingMatchesVisibleTitle: true,
        applyControl: true,
      }),
    )
    expect(result.kind).toBe('JOB_DETAIL')
    expect(result.detailGate).toBe(true)
  })

  it('a JobPosting on a list page is a penalty and blocks the detail gate', () => {
    const result = identifyPage(
      base({
        hostLooksCareers: true,
        pathLooksCareers: true,
        title: 'Jobs',
        distinctJobLinks: 6,
        validJobPostingCount: 1,
        jobPostingMatchesVisibleTitle: true,
        applyControl: true,
      }),
    )
    expect(result.detailGate).toBe(false)
    expect(result.reasons).toContain('jobposting_on_list_page')
  })

  it('a job title with no structured data and no ATS does not pass the detail gate', () => {
    const result = identifyPage(base({ title: 'Senior Engineer - Acme', headings: ['Senior Engineer'], applyControl: true }))
    expect(result.detailGate).toBe(false)
  })

  it('an ATS job-detail path with Apply and no JSON-LD still passes the detail gate', () => {
    const result = identifyPage(
      base({
        pathLooksCareers: true,
        atsHost: true,
        title: 'Backend Engineer',
        headings: ['Backend Engineer'],
        applyControl: true,
      }),
    )
    expect(result.kind).toBe('JOB_DETAIL')
    expect(result.detailGate).toBe(true)
  })
})

describe('spoof and noise cases', () => {
  it('a restricted or captcha page is never identified', () => {
    expect(identifyPage(base({ restricted: true, hostLooksCareers: true })).kind).toBe('NONE')
    expect(identifyPage(base({ hasCaptcha: true, hostLooksCareers: true })).kind).toBe('NONE')
  })

  it('a long advice article is capped and does not display', () => {
    const result = identifyPage(base({ proseHeavy: true, pathLooksCareers: true, title: 'How to write a careers page' }))
    expect(result.displayAllowed).toBe(false)
    expect(result.score).toBeLessThan(IDENTITY_INFO_THRESHOLD)
  })

  it('repeated identical links count once (carousel clones)', () => {
    // The collector dedupes by href; the scorer sees the distinct count.
    const doc = document.implementation.createHTMLDocument('Jobs at Acme')
    const link = '<a href="/jobs/123">Software Engineer</a>'
    doc.body.innerHTML = `<main>${Array.from({ length: 10 }, () => link).join('')}</main>`
    const result = detectPageIdentity(doc, 'https://acme.test/careers', { atsHost: false })
    expect(result.kind).not.toBe('JOB_LIST')
    expect(result.displayAllowed).toBe(false)
  })

  it('a search form hidden with display:none does not count', () => {
    const doc = document.implementation.createHTMLDocument('Careers at Acme')
    doc.body.innerHTML = `
      <div style="display:none"><form>
        <input placeholder="Job title or keyword" />
        <input placeholder="Location" />
      </form></div>`
    const result = detectPageIdentity(doc, 'https://careers.acme.test/', { atsHost: false })
    expect(result.displayAllowed).toBe(false)
    // The hidden form must add no search evidence (family E), only the host can count.
    expect(result.families.E ?? 0).toBe(0)
  })

  it('counts ATS jobdetail.ftl links as a job list', () => {
    const doc = document.implementation.createHTMLDocument('Job List')
    const rows = [1, 2, 3, 4]
      .map((id) => `<li><a href="jobdetail.ftl?job=${100 + id}">Platform Engineer ${id}</a></li>`)
      .join('')
    doc.body.innerHTML = `<main><h1>Search for jobs</h1><p>12 jobs found</p><ul>${rows}</ul></main>`
    const result = detectPageIdentity(doc, 'https://company.taleo.net/careersection/ex/joblist.ftl', { atsHost: true })
    expect(result.kind).toBe('JOB_LIST')
    expect(result.displayAllowed).toBe(true)
  })

  it('a visible job search with keyword and location fields is recognised from the DOM', () => {
    const doc = document.implementation.createHTMLDocument('Careers at Acme')
    doc.body.innerHTML = `
      <nav><a href="/locations">Locations</a><a href="/teams">Teams</a><a href="/benefits">Benefits</a></nav>
      <main><form>
        <input placeholder="Search by job title or keyword" />
        <input placeholder="City, state or country" />
      </form></main>`
    const result = detectPageIdentity(doc, 'https://careers.acme.test/', { atsHost: false })
    expect(result.kind).toBe('CAREERS_LANDING')
  })

  it('invalid JSON-LD never counts', () => {
    const doc = document.implementation.createHTMLDocument('Senior Engineer at Acme')
    doc.body.innerHTML = `<h1>Senior Engineer</h1><script type="application/ld+json">{not json</script>`
    const result = detectPageIdentity(doc, 'https://acme.test/jobs/1', { atsHost: false })
    expect(result.detailGate).toBe(false)
  })
})

describe('known career sites', () => {
  it('matches exact host and subdomains, and path-scoped entries only under their section', () => {
    expect(matchKnownCareerSite('careers.microsoft.com', '/')?.host).toBe('careers.microsoft.com')
    expect(matchKnownCareerSite('www.google.com', '/about/careers/applications/')).not.toBeNull()
    expect(matchKnownCareerSite('www.google.com', '/search')).toBeNull()
    expect(matchKnownCareerSite('careers.google.com.evil.test', '/')).toBeNull()
  })
})
