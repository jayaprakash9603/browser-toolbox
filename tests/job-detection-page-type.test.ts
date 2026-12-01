// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import {
  PAGE_DETECTION_RULES,
  PAGE_DETECTION_RULES_VERSION,
  analyzeDocument,
  collectPageDetectionInput,
  compileRuleRegex,
  confidenceBand,
  detectPageType,
  hasCandidateTrackerText,
  isApplicationEndPath,
  isCandidateTrackerPath,
  isGenericJobTitle,
  isListingHubPath,
  phrasesToRegex,
  type PageDetectionInput,
} from '@/core/jobDetection'

const LONG_DESCRIPTION = 'Job description: build reliable backend services. '.repeat(6)

function base(overrides: Partial<PageDetectionInput> = {}): PageDetectionInput {
  return {
    url: 'https://example.com/',
    hostname: 'example.com',
    pathname: '/',
    search: '',
    title: 'Example',
    textSample: '',
    restricted: false,
    hasCaptcha: false,
    hasPasswordField: false,
    hasStructuredJobPosting: false,
    hasRecruitmentMetaDescription: false,
    portal: { matched: false, isKnownPortal: false, isAts: false, isCareerPath: false, portalName: null },
    job: {
      jobTitle: null,
      companyName: null,
      jobLocation: null,
      jobDescription: null,
      jobId: null,
      requisitionId: null,
      employmentType: null,
      experienceRequired: null,
    },
    applyButtonsCount: 0,
    hasJobDescriptionSection: false,
    formCount: 0,
    listing: {
      jobCardCount: 0,
      jobTitleLinkCount: 0,
      searchFilterControlCount: 0,
      repeatedLocationCount: 0,
      hasResultCountText: false,
      hasEmptyResultsText: false,
    },
    ...overrides,
  }
}

describe('page-type rules', () => {
  it('is versioned and has spec-aligned signal weights', () => {
    expect(PAGE_DETECTION_RULES.version).toBe(PAGE_DETECTION_RULES_VERSION)
    const sum = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0)
    expect(sum(PAGE_DETECTION_RULES.portalWeights)).toBe(100)
    expect(sum(PAGE_DETECTION_RULES.listingWeights)).toBe(100)
    expect(sum(PAGE_DETECTION_RULES.detailWeights)).toBe(100)
  })

  it('maps scores to the spec confidence bands', () => {
    expect(confidenceBand(0)).toBe('IGNORE')
    expect(confidenceBand(19)).toBe('IGNORE')
    expect(confidenceBand(20)).toBe('MONITOR')
    expect(confidenceBand(45)).toBe('CONTINUE_ANALYSIS')
    expect(confidenceBand(60)).toBe('RECOGNIZED')
    expect(confidenceBand(75)).toBe('HIGH')
    expect(confidenceBand(90)).toBe('VERY_HIGH')
  })

  it('rejects unsafe or invalid regex sources from rule config', () => {
    expect(compileRuleRegex('(job|jobs)/[^/?#]+')).not.toBeNull()
    expect(compileRuleRegex('(a+)+$')).toBeNull() // nested quantifier
    expect(compileRuleRegex('(a|b*)*')).toBeNull()
    expect(compileRuleRegex('([unclosed')).toBeNull()
    expect(compileRuleRegex('a'.repeat(301))).toBeNull()
    expect(compileRuleRegex('(a)\\1')).toBeNull() // backreference
  })

  it('escapes plain phrases so they are never treated as regex', () => {
    const re = phrasesToRegex(['work with us', 'c++'])
    expect(re.test('Come and WORK   WITH US today')).toBe(true)
    expect(re.test('learn c++ now')).toBe(true)
    expect(re.test('learn cpp now')).toBe(false)
  })
})

describe('page-type scoring', () => {
  it('classifies a multi-job search page as a listing with a notice, never a save prompt', () => {
    const result = detectPageType(
      base({
        hostname: 'jobs.acme.com',
        pathname: '/jobs',
        search: '?q=engineer',
        title: 'Jobs at Acme',
        textSample: 'Engineer Developer 24 jobs found Remote Bangalore Bangalore',
        portal: { matched: true, isKnownPortal: false, isAts: false, isCareerPath: true, portalName: 'Acme' },
        listing: {
          jobCardCount: 6,
          jobTitleLinkCount: 6,
          searchFilterControlCount: 2,
          repeatedLocationCount: 6,
          hasResultCountText: true,
          hasEmptyResultsText: false,
        },
      }),
    )
    expect(result.pageType).toBe('JOB_LISTING')
    expect(result.popupAction).toBe('SHOW_LISTING_NOTICE')
    expect(result.isSaveCandidate).toBe(false)
    expect(result.scores.listing).toBeGreaterThanOrEqual(60)
  })

  it('does not classify a job title alone as a job detail page', () => {
    const result = detectPageType(
      base({
        hostname: 'example.com',
        pathname: '/careers/senior-engineer',
        title: 'Senior Engineer',
        textSample: 'Senior Engineer',
        portal: { matched: false, isKnownPortal: false, isAts: false, isCareerPath: true, portalName: null },
        job: { ...base().job, jobTitle: 'Senior Engineer' },
      }),
    )
    expect(result.pageType).not.toBe('JOB_DETAIL')
    expect(result.popupAction).toBe('NONE')
  })

  it('classifies a complete ATS job posting as a job detail with a save prompt', () => {
    const result = detectPageType(
      base({
        url: 'https://acme.wd5.myworkdayjobs.com/en-US/External/job/Backend-Engineer/JR-102',
        hostname: 'acme.wd5.myworkdayjobs.com',
        pathname: '/en-US/External/job/Backend-Engineer/JR-102',
        title: 'Backend Engineer - Acme',
        textSample: `Job Description ${LONG_DESCRIPTION} Apply`,
        portal: { matched: true, isKnownPortal: true, isAts: true, isCareerPath: false, portalName: 'Workday' },
        applyButtonsCount: 1,
        hasJobDescriptionSection: true,
        job: {
          jobTitle: 'Backend Engineer',
          companyName: 'Acme',
          jobLocation: 'Bangalore',
          jobDescription: LONG_DESCRIPTION,
          jobId: 'JR-102',
          requisitionId: null,
          employmentType: 'Full-time',
          experienceRequired: null,
        },
      }),
    )
    expect(result.pageType).toBe('JOB_DETAIL')
    expect(result.popupAction).toBe('SHOW_SAVE_JOB_PROMPT')
    expect(result.isSaveCandidate).toBe(true)
    expect(result.scores.detail).toBeGreaterThanOrEqual(60)
    expect(result.positiveSignals).toContain('detail:applyAction')
  })

  it('still detects a job description without an apply button, but records the missing action', () => {
    const result = detectPageType(
      base({
        url: 'https://boards.greenhouse.io/acme/jobs/554433',
        hostname: 'boards.greenhouse.io',
        pathname: '/acme/jobs/554433',
        title: 'Data Analyst',
        textSample: `Job Description ${LONG_DESCRIPTION}`,
        portal: { matched: true, isKnownPortal: true, isAts: true, isCareerPath: false, portalName: 'Greenhouse' },
        applyButtonsCount: 0,
        hasJobDescriptionSection: true,
        job: { ...base().job, jobTitle: 'Data Analyst', companyName: 'Acme', jobDescription: LONG_DESCRIPTION },
      }),
    )
    expect(result.positiveSignals).not.toContain('detail:applyAction')
    expect(result.pageType).toBe('JOB_DETAIL')
  })

  it('reports empty search results without a save prompt', () => {
    const result = detectPageType(
      base({
        hostname: 'jobs.acme.com',
        pathname: '/jobs',
        search: '?q=zzz',
        title: 'Jobs at Acme',
        textSample: 'No matching jobs found for your search',
        portal: { matched: true, isKnownPortal: false, isAts: false, isCareerPath: true, portalName: 'Acme' },
        listing: {
          jobCardCount: 0,
          jobTitleLinkCount: 0,
          searchFilterControlCount: 1,
          repeatedLocationCount: 0,
          hasResultCountText: false,
          hasEmptyResultsText: true,
        },
      }),
    )
    expect(result.pageType).toBe('JOB_LISTING_EMPTY')
    expect(result.popupAction).toBe('NONE')
  })

  it('treats talent community, job alert and login pages as recruitment, not jobs', () => {
    const login = detectPageType(
      base({
        hostname: 'careers.acme.com',
        pathname: '/candidate-login',
        title: 'Candidate Login',
        textSample: 'Sign in to apply with your email and password',
        portal: { matched: true, isKnownPortal: false, isAts: false, isCareerPath: true, portalName: 'Acme' },
      }),
    )
    expect(login.pageType).toBe('RECRUITMENT_NON_JOB')
    expect(login.popupAction).toBe('NONE')
    expect(login.negativeSignals).toEqual(expect.arrayContaining(['non_job_recruitment_pages']))

    const community = detectPageType(
      base({
        hostname: 'careers.acme.com',
        pathname: '/talent-community',
        title: 'Join our talent community',
        textSample: 'Join our talent community to get job alerts and updates',
        portal: { matched: true, isKnownPortal: false, isAts: false, isCareerPath: true, portalName: 'Acme' },
      }),
    )
    expect(community.popupAction).toBe('NONE')
    expect(community.pageType).not.toBe('JOB_DETAIL')
  })

  it('ignores blog and advice articles even when they mention careers', () => {
    const result = detectPageType(
      base({
        url: 'https://blog.acme.com/blog/how-to-prepare-for-interviews',
        hostname: 'blog.acme.com',
        pathname: '/blog/how-to-prepare-for-interviews',
        title: 'How to prepare for interviews',
        textSample: 'Interview tips and career advice for job seekers',
        portal: { matched: false, isKnownPortal: false, isAts: false, isCareerPath: false, portalName: null },
      }),
    )
    expect(result.negativeSignals).toEqual(expect.arrayContaining(['advice_and_blog_articles', 'advice_text']))
    expect(result.popupAction).toBe('NONE')
    expect(result.pageType).not.toBe('JOB_DETAIL')
  })

  it('ignores browser-internal, search-engine, CAPTCHA and PDF pages entirely', () => {
    expect(detectPageType(base({ url: 'chrome://extensions', restricted: true })).pageType).toBe('IGNORED')
    expect(detectPageType(base({ url: 'chrome-extension://abc/page.html' })).pageType).toBe('IGNORED')

    const search = detectPageType(
      base({
        url: 'https://www.google.com/search?q=software+jobs',
        hostname: 'www.google.com',
        pathname: '/search',
        search: '?q=software+jobs',
      }),
    )
    expect(search.pageType).toBe('IGNORED')
    expect(search.ignoredReason).toBe('search_engine_results')

    // Google's homepage is not a search-results page and must not be hard-blocked by host alone.
    expect(detectPageType(base({ hostname: 'www.google.com', pathname: '/' })).ignoredReason).toBeNull()

    expect(detectPageType(base({ hasCaptcha: true })).ignoredReason).toBe('captcha_page')
    expect(detectPageType(base({ pathname: '/files/resume.pdf' })).ignoredReason).toBe('pdf_document')
  })

  it('treats marketing, greetings, and hub titles as generic, not as a role name', () => {
    expect(isGenericJobTitle('Search for your career at Acme.')).toBe(true)
    expect(isGenericJobTitle('Hello, j!')).toBe(true)
    expect(isGenericJobTitle('job details - Acme')).toBe(true)
    expect(isGenericJobTitle('Careers')).toBe(true)
    expect(isGenericJobTitle('Software Engineer, Backend')).toBe(false)
  })

  it('recognizes careers search hubs without treating /results/{id} as a list', () => {
    expect(isListingHubPath('/about/careers/applications')).toBe(true)
    expect(isListingHubPath('/careers/applications/jobs/results')).toBe(true)
    expect(isListingHubPath('/careers/applications/jobs/results/123456-software-engineer')).toBe(false)
    expect(isListingHubPath('/careers/applications/dashboard')).toBe(false)
    expect(compileRuleRegex('(^|/)(about-us|about(?!/(careers?|jobs))|contact)(/|$)')).not.toBeNull()
  })

  it('does not treat a careers search list URL as a job detail', () => {
    const result = detectPageType(
      base({
        url: 'https://careers.acme.com/careers/applications/',
        hostname: 'careers.acme.com',
        pathname: '/careers/applications/',
        title: 'Search for your career at Acme.',
        textSample: 'Search for your career at Acme. 48 jobs found Software Engineer Sunnyvale',
        portal: { matched: true, isKnownPortal: false, isAts: false, isCareerPath: true, portalName: 'Acme' },
        job: { ...base().job, jobTitle: 'Search for your career at Acme.', companyName: 'Acme' },
        listing: {
          jobCardCount: 8,
          jobTitleLinkCount: 8,
          searchFilterControlCount: 2,
          repeatedLocationCount: 8,
          hasResultCountText: true,
          hasEmptyResultsText: false,
        },
      }),
    )
    expect(result.pageType).toBe('JOB_LISTING')
    expect(result.popupAction).toBe('SHOW_LISTING_NOTICE')
    expect(result.isSaveCandidate).toBe(false)
  })

  it('treats applied-job dashboards as recruitment chrome, never a posting or list', () => {
    expect(isCandidateTrackerPath('/careers/applications/dashboard')).toBe(true)
    expect(isCandidateTrackerPath('/about/careers/applications/dashboard')).toBe(true)
    expect(isCandidateTrackerPath('/my-applications')).toBe(true)
    expect(isCandidateTrackerPath('/careers/applications')).toBe(false)
    expect(isCandidateTrackerPath('/careers/applications/jobs/results/123-backend')).toBe(false)
    expect(isCandidateTrackerPath('/about/careers/applications/apply/abc-123/review')).toBe(false)
    expect(hasCandidateTrackerText('Hello, j! Applications Submitted (1) Draft (0) Archive (3)')).toBe(true)
    expect(hasCandidateTrackerText('Search jobs. 48 jobs found. Software Engineer')).toBe(false)

    const result = detectPageType(
      base({
        url: 'https://careers.acme.com/careers/applications/dashboard',
        hostname: 'careers.acme.com',
        pathname: '/careers/applications/dashboard',
        title: 'Applications',
        textSample: 'Hello, j! Help Acme get to know you. View your Careers Profile. Applications Submitted (1) Draft (0) Archive (3) Software Engineer II, Platform - Bengaluru Updated 2 minutes ago Submitted',
        portal: { matched: true, isKnownPortal: false, isAts: false, isCareerPath: true, portalName: 'Acme' },
        job: {
          ...base().job,
          jobTitle: 'Software Engineer II, Platform - Bengaluru',
          companyName: 'Acme',
          jobLocation: 'Bengaluru',
          jobDescription: LONG_DESCRIPTION,
        },
        hasJobDescriptionSection: true,
        listing: {
          jobCardCount: 1,
          jobTitleLinkCount: 0,
          searchFilterControlCount: 0,
          repeatedLocationCount: 1,
          hasResultCountText: false,
          hasEmptyResultsText: false,
        },
      }),
    )
    expect(result.pageType).toBe('RECRUITMENT_NON_JOB')
    expect(result.popupAction).toBe('NONE')
    expect(result.isSaveCandidate).toBe(false)
    expect(result.negativeSignals).toEqual(expect.arrayContaining(['candidate_tracker']))
  })

  it('recognizes generic application review/submit paths as the end of an apply flow', () => {
    expect(isApplicationEndPath('/jobs/4412/apply/review')).toBe(true)
    expect(isApplicationEndPath('/about/careers/applications/apply/abc-123/review')).toBe(true)
    expect(isApplicationEndPath('/application/review')).toBe(true)
    expect(isApplicationEndPath('/review-application')).toBe(true)
    expect(isApplicationEndPath('/jobs/4412/apply')).toBe(false)
    expect(isApplicationEndPath('/careers/applications/dashboard')).toBe(false)
    expect(isApplicationEndPath('/careers/applications/jobs/results/123-backend')).toBe(false)

    const review = detectPageType(
      base({
        url: 'https://careers.acme.com/jobs/4412/apply/review',
        hostname: 'careers.acme.com',
        pathname: '/jobs/4412/apply/review',
        title: 'Review your application',
        textSample: 'Review your application. Consent. Apply.',
      }),
    )
    expect(review.popupAction).toBe('NONE')
    expect(review.isSaveCandidate).toBe(false)
  })

  it('requires two independent listing signal groups for a high-confidence listing', () => {
    // Only a listing-looking URL: one group, so it must not reach the listing threshold.
    const weak = detectPageType(base({ hostname: 'example.com', pathname: '/jobs', title: 'Jobs' }))
    expect(weak.scores.listing).toBeLessThanOrEqual(59)
    expect(weak.pageType).not.toBe('JOB_LISTING')
  })

  it('flags ambiguous pages for AI fallback only when deterministic scores are inconclusive', () => {
    const ambiguous = detectPageType(
      base({
        hostname: 'careers.acme.com',
        pathname: '/people',
        title: 'Careers',
        textSample: 'Careers',
        portal: { matched: true, isKnownPortal: false, isAts: false, isCareerPath: true, portalName: 'Acme' },
      }),
    )
    expect(ambiguous.needsAiClassification).toBe(ambiguous.scores.portal >= 40 && ambiguous.scores.portal <= 59)
  })
})

describe('DOM collection and integration', () => {
  it('collects listing metrics from a real search-results DOM and attaches pageDetection', () => {
    const doc = document.implementation.createHTMLDocument('Jobs at Acme')
    const cards = [1, 2, 3]
      .map(
        (i) => `<article class="job-card">
          <a href="/jobs/${1000 + i}">Software Engineer ${i}</a>
          <span class="location">Bangalore</span>
        </article>`,
      )
      .join('')
    doc.body.innerHTML = `
      <h1>Jobs at Acme</h1>
      <p>24 jobs found</p>
      <select name="department"><option>Engineering</option></select>
      <input type="search" name="keywords" />
      ${cards}`

    const parts = {
      portal: { matched: true, isKnownPortal: false, isAts: false, isCareerPath: true, portalName: 'Acme', portalId: 'company_careers', canonicalUrl: '', score: 65, hasJobQueryHint: false, embeddedAtsFrame: null },
      job: base().job,
      form: { hasCaptcha: false, formCount: 0 },
      semantic: { applyButtonsCount: 0, hasJobDescriptionSection: false },
    }
    const input = collectPageDetectionInput(doc, 'https://careers.acme.com/jobs?q=engineer', parts)
    expect(input.listing.jobCardCount).toBe(3)
    expect(input.listing.jobTitleLinkCount).toBe(3)
    expect(input.listing.hasResultCountText).toBe(true)

    const snapshot = analyzeDocument(doc, 'https://careers.acme.com/jobs?q=engineer')
    expect(snapshot.pageDetection?.rulesVersion).toBe(PAGE_DETECTION_RULES_VERSION)
    expect(snapshot.pageDetection?.pageType).toBe('JOB_LISTING')
    expect(snapshot.pageDetection?.popupAction).not.toBe('SHOW_SAVE_JOB_PROMPT')
  })

  it('detects JSON-LD JobPosting metadata as a recruitment signal', () => {
    const doc = document.implementation.createHTMLDocument('Role')
    doc.head.innerHTML = `<script type="application/ld+json">{"@type":"JobPosting","title":"QA"}</script>`
    const input = collectPageDetectionInput(doc, 'https://example.com/role', {
      portal: { matched: false, isKnownPortal: false, isAts: false, isCareerPath: false, portalName: null, portalId: null, canonicalUrl: '', score: 0, hasJobQueryHint: false, embeddedAtsFrame: null },
      job: base().job,
      form: { hasCaptcha: false, formCount: 0 },
      semantic: { applyButtonsCount: 0, hasJobDescriptionSection: false },
    })
    expect(input.hasStructuredJobPosting).toBe(true)
  })
})
