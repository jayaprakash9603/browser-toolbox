// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import {
  DEFAULT_PORTAL_REGISTRY,
  DEFAULT_PORTAL_REGISTRY_ISSUES,
  compileBuiltinPortals,
  detectEmbeddedAtsFrame,
  hostMatchesAny,
  matchJobPortal,
  normalizeHost,
  validatePortalRegistry,
} from '@/core/jobDetection'

describe('portal registry config', () => {
  it('ships a valid, versioned registry with no load issues', () => {
    expect(DEFAULT_PORTAL_REGISTRY_ISSUES).toEqual([])
    expect(DEFAULT_PORTAL_REGISTRY.version).toMatch(/^\d{4}\.\d{2}\.\d{2}/)
    expect(DEFAULT_PORTAL_REGISTRY.portals.length).toBeGreaterThanOrEqual(70)
  })

  it('covers the spec ATS list and newly added India and international boards', () => {
    const ids = new Set(DEFAULT_PORTAL_REGISTRY.portals.map((p) => p.id))
    for (const id of [
      'workday', 'greenhouse', 'lever', 'ashby', 'smartrecruiters', 'icims', 'taleo', 'successfactors',
      'workable', 'teamtailor', 'personio', 'recruitee', 'bamboohr', 'jobvite', 'breezy', 'pinpoint',
      'jazzhr', 'comeet', 'applicantpro', 'pageup', 'adp_recruiting', 'avature', 'phenom', 'eightfold',
      'paylocity', 'ukg', 'dayforce', 'rippling', 'naukri', 'foundit', 'shine', 'timesjobs',
      'freshersworld', 'cutshort', 'instahyre', 'hirist', 'apna', 'workindia', 'iimjobs', 'wellfound',
      'internshala', 'indeed', 'linkedin', 'glassdoor', 'ziprecruiter', 'monster', 'careerbuilder',
      'dice', 'simplyhired', 'talent_com', 'jooble', 'reed', 'totaljobs', 'seek', 'jora', 'bayt',
      'gulftalent', 'naukrigulf', 'eurojobs',
    ]) {
      expect(ids.has(id), `missing portal ${id}`).toBe(true)
    }
  })

  it('validator skips invalid entries, keeps valid ones, and reports why', () => {
    const { registry, issues } = validatePortalRegistry({
      version: '1',
      portals: [
        { id: 'good_one', name: 'Good', kind: 'job_board', hosts: ['Good-Jobs.example.com.'] },
        { id: 'bad_host', name: 'Bad', kind: 'job_board', hosts: ['https://bad.example/path'] },
        { id: 'unsafe_path', name: 'Unsafe', kind: 'ats', hosts: ['unsafe.example'], pathPatterns: ['(a+)+$'] },
        { id: 'good_one', name: 'Dup', kind: 'ats', hosts: ['dup.example'] },
        { id: 'no_name', kind: 'ats', hosts: ['noname.example'] },
        { id: 'bad_kind', name: 'Kind', kind: 'other', hosts: ['kind.example'] },
      ],
      companyCareers: { subdomainLabels: ['careers', 'x y'], pathTokens: ['careers?', '(a+)+'] },
    })
    expect(registry.portals.map((p) => p.id)).toEqual(['good_one'])
    expect(registry.portals[0].hosts).toEqual(['good-jobs.example.com'])
    expect(issues.length).toBeGreaterThanOrEqual(6)
    expect(issues.join('\n')).toMatch(/invalid host/)
    expect(issues.join('\n')).toMatch(/unsafe or invalid pathPattern/)
    expect(issues.join('\n')).toMatch(/duplicate id/)
    expect(registry.companyCareers.subdomainLabels).toEqual(['careers'])
    expect(registry.companyCareers.pathTokens).toEqual(['careers?'])
  })

  it('does not throw on garbage input', () => {
    expect(() => validatePortalRegistry(null)).not.toThrow()
    expect(() => validatePortalRegistry({ portals: 'nope' })).not.toThrow()
    expect(validatePortalRegistry({ portals: 'nope' }).issues.length).toBeGreaterThan(0)
  })

  it('excludes disabled portals from compiled matchers', () => {
    const { registry } = validatePortalRegistry({
      version: '1',
      portals: [
        { id: 'off_board', name: 'Off', kind: 'job_board', enabled: false, hosts: ['off.example'] },
        { id: 'on_board', name: 'On', kind: 'job_board', hosts: ['on.example'] },
      ],
      companyCareers: {},
    })
    const ids = compileBuiltinPortals(registry).map((p) => p.id)
    expect(ids).toEqual(['on_board'])
  })
})

describe('host matching is exact or validated subdomain only', () => {
  it('normalizes hostnames and rejects non-hostnames', () => {
    expect(normalizeHost('WWW.Example.COM.')).toBe('example.com')
    expect(normalizeHost('https://example.com')).toBeNull()
    expect(normalizeHost('localhost')).toBeNull()
    expect(normalizeHost('-bad.example.com')).toBeNull()
  })

  it('matches the host itself and its subdomains, never lookalikes', () => {
    expect(hostMatchesAny('acme.wd5.myworkdayjobs.com', ['myworkdayjobs.com'])).toBe(true)
    expect(hostMatchesAny('myworkdayjobs.com', ['myworkdayjobs.com'])).toBe(true)
    expect(hostMatchesAny('notmyworkdayjobs.com', ['myworkdayjobs.com'])).toBe(false)
    expect(hostMatchesAny('myworkdayjobs.com.evil.test', ['myworkdayjobs.com'])).toBe(false)
  })
})

describe('Module 24 portal recognition scenarios', () => {
  it('company-owned /careers path is generic company_careers, not a named portal', () => {
    const r = matchJobPortal('https://www.example.com/about/careers/applications/jobs/results')
    expect(r.isCareerPath).toBe(true)
    expect(r.matched).toBe(true)
    expect(r.portalId).toBe('company_careers')
    expect(r.isKnownPortal).toBe(false)
    expect(matchJobPortal('https://www.example.com/search?q=jobs').portalId).not.toBe('company_careers')
  })

  it('generic company /careers URL', () => {
    const r = matchJobPortal('https://acme.com/careers')
    expect(r.matched).toBe(true)
    expect(r.isCareerPath).toBe(true)
    expect(r.isKnownPortal).toBe(false)
  })

  it('Naukri search results', () => {
    expect(matchJobPortal('https://www.naukri.com/software-engineer-jobs-in-bangalore').portalId).toBe('naukri')
  })

  it('LinkedIn Jobs listing and Indeed India job detail', () => {
    expect(matchJobPortal('https://www.linkedin.com/jobs/search/?keywords=react').portalId).toBe('linkedin')
    expect(matchJobPortal('https://in.indeed.com/viewjob?jk=abc12345').portalId).toBe('indeed')
    expect(matchJobPortal('https://www.linkedin.com/feed/').portalId).not.toBe('linkedin')
  })

  it('Workday, Greenhouse, Lever, Ashby, SmartRecruiters, Taleo, SuccessFactors, Workable', () => {
    expect(matchJobPortal('https://acme.wd5.myworkdayjobs.com/en-US/External/job/Backend/JR-102').portalId).toBe('workday')
    expect(matchJobPortal('https://boards.greenhouse.io/stripe/jobs/554433').portalId).toBe('greenhouse')
    expect(matchJobPortal('https://jobs.eu.lever.co/acme/a1b2c3').portalId).toBe('lever')
    expect(matchJobPortal('https://jobs.ashbyhq.com/linear/1234').portalId).toBe('ashby')
    expect(matchJobPortal('https://jobs.smartrecruiters.com/Acme/743999').portalId).toBe('smartrecruiters')
    expect(matchJobPortal('https://acme.taleo.net/careersection/2/jobdetail.ftl?job=123').portalId).toBe('taleo')
    expect(matchJobPortal('https://career5.successfactors.com/career?career_job_req_id=1').portalId).toBe('successfactors')
    expect(matchJobPortal('https://apply.workable.com/acme/j/ABC123').portalId).toBe('workable')
  })

  it('unknown ATS hosted on a company domain is recognized by career path', () => {
    const r = matchJobPortal('https://careers.nebula-systems.example/team/platform-404')
    expect(r.isCareerPath).toBe(true)
    expect(r.matched).toBe(true)
  })

  it('localized career paths are recognized', () => {
    for (const url of [
      'https://www.example.de/de/karriere',
      'https://www.example.fr/fr/carrieres',
      'https://www.example.es/es/empleos',
      'https://www.example.in/hi/careers',
      'https://www.example.in/in/jobs',
    ]) {
      expect(matchJobPortal(url).isCareerPath, url).toBe(true)
    }
  })

  it('career subdomain labels from the spec are recognized', () => {
    expect(matchJobPortal('https://join.acme.co.in/').isCareerPath).toBe(true)
    expect(matchJobPortal('https://workwithus.acme.com/').isCareerPath).toBe(true)
    expect(matchJobPortal('https://jobopenings.acme.com/').isCareerPath).toBe(true)
  })
})

describe('Module 24 negative portal cases', () => {
  it('ignores a brand name that appears only in a path or query string', () => {
    const redirect = matchJobPortal('https://evil.example/redirect?to=https://www.naukri.com/job')
    expect(redirect.portalId).not.toBe('naukri')
    const path = matchJobPortal('https://evil.example/naukri.com/jobs/123')
    expect(path.portalId).not.toBe('naukri')
  })

  it('does not match lookalike domains', () => {
    expect(matchJobPortal('https://naukri.com.evil.example/jobs').portalId).not.toBe('naukri')
    expect(matchJobPortal('https://notgreenhouse.io/jobs/1').portalId).not.toBe('greenhouse')
  })

  it('does not treat the corporate Workday marketing site as an ATS', () => {
    expect(matchJobPortal('https://www.workday.com/en-us/company.html').portalId).not.toBe('workday')
  })

  it('a job-board host alone without a job path does not match a path-restricted portal', () => {
    expect(matchJobPortal('https://www.shine.com/about-us').portalId).not.toBe('shine')
  })

  it('a job query hint still allows a company page to match', () => {
    expect(matchJobPortal('https://acme.example/position?jobId=5').matched).toBe(true)
  })
})

describe('embedded ATS frames', () => {
  it('detects an ATS iframe by parsed host and ignores ATS names in query strings', () => {
    const doc = document.implementation.createHTMLDocument('Careers')
    doc.body.innerHTML = '<iframe src="https://boards.greenhouse.io/embed/job_board?for=acme"></iframe>'
    expect(detectEmbeddedAtsFrame(doc)).toBe('greenhouse.io')

    const decoy = document.implementation.createHTMLDocument('Ad')
    decoy.body.innerHTML = '<iframe src="https://example.com/?ref=greenhouse.io"></iframe>'
    expect(detectEmbeddedAtsFrame(decoy)).toBeNull()
  })
})
