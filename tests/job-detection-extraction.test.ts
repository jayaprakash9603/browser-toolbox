// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import {
  aliasToField,
  buildAiExtractionText,
  cleanJobDescription,
  extractJobData,
  extractionNeedsAi,
  groundAiExtraction,
  matchJobPortal,
  mergeAiExtraction,
  parseDateOnly,
  parseExperience,
  parseSalary,
  scrubForAi,
  splitLocationAndArrangement,
  textAppearsOnPage,
} from '@/core/jobDetection'

function doc(html: string, title = ''): Document {
  const d = document.implementation.createHTMLDocument(title)
  d.body.innerHTML = html
  return d
}

function extract(html: string, url: string, title = '') {
  const d = doc(html, title)
  return extractJobData(d, url, matchJobPortal(url, [], d))
}

describe('label aliases (Module 5.1–5.5)', () => {
  it('maps spec aliases to fields and ignores unrelated labels', () => {
    expect(aliasToField('Job Title')).toBe('title')
    expect(aliasToField('Requisition Title')).toBe('title')
    expect(aliasToField('Hiring Organization:')).toBe('company')
    expect(aliasToField('Primary Location')).toBe('location')
    expect(aliasToField('Notes')).toBeNull()
  })

  it('reads definition-list, table and inline "Label: value" pairs', () => {
    const job = extract(
      `<main>
        <dl><dt>Department</dt><dd>Engineering</dd></dl>
        <table><tr><th>Posting ID</th><td>P-7781</td></tr></table>
        <p>Team: Payments Platform</p>
        <p><strong>Openings:</strong> 3</p>
      </main>`,
      'https://careers.acme.com/job/7781',
    )
    expect(job.details?.department).toBe('Engineering')
    expect(job.details?.team).toBe('Payments Platform')
    expect(job.details?.openings).toBe(3)
    expect(job.jobId).not.toBeNull()
  })
})

describe('work arrangement is separated from location', () => {
  it('a bare arrangement word never becomes a location', () => {
    expect(splitLocationAndArrangement('Remote')).toEqual({ location: null, workMode: 'remote' })
    expect(splitLocationAndArrangement('Work from home')).toEqual({ location: null, workMode: 'remote' })
  })

  it('splits attached arrangement words from the physical location', () => {
    expect(splitLocationAndArrangement('Remote - Bengaluru')).toEqual({ location: 'Bengaluru', workMode: 'remote' })
    expect(splitLocationAndArrangement('Pune (Hybrid)')).toEqual({ location: 'Pune', workMode: 'hybrid' })
    expect(splitLocationAndArrangement('Bengaluru, India')).toEqual({ location: 'Bengaluru, India', workMode: null })
  })

  it('applies the split during extraction from a labelled location', () => {
    const job = extract('<main><p>Location: Remote - Bengaluru</p></main>', 'https://careers.acme.com/x')
    expect(job.jobLocation).toBe('Bengaluru')
    expect(job.workMode).toBe('remote')
  })
})

describe('title and company validation', () => {
  it('structured-data title that is not on the visible page is replaced by the visible heading', () => {
    const d = doc(
      `<script type="application/ld+json">{"@type":"JobPosting","title":"Senior Backend Engineer","hiringOrganization":{"name":"Acme"}}</script>
       <h1>Backend Engineer II</h1>`,
    )
    const job = extractJobData(d, 'https://careers.acme.com/jobs/1', matchJobPortal('https://careers.acme.com/jobs/1', [], d))
    expect(job.jobTitle).toBe('Backend Engineer II')
    expect(job.details?.structuredTitleValidated).toBe(false)
  })

  it('a title present in the visible page is marked validated', () => {
    const d = doc(
      `<script type="application/ld+json">{"@type":"JobPosting","title":"Data Analyst","hiringOrganization":{"name":"Acme"}}</script>
       <h1>Data Analyst</h1>`,
    )
    const job = extractJobData(d, 'https://careers.acme.com/jobs/2', matchJobPortal('https://careers.acme.com/jobs/2', [], d))
    expect(job.details?.structuredTitleValidated).toBe(true)
  })

  it('labelled company beats a company guessed from the hostname', () => {
    const job = extract(
      '<main><h1>Platform Engineer</h1><p>Employer: Nebula Robotics</p></main>',
      'https://careers.nebula-systems.example/team/p1',
      'Platform Engineer',
    )
    expect(job.companyName).toBe('Nebula Robotics')
    expect(job.details?.companySource).toBe('label')
  })

  it('a host-only company guess is reported as a host guess when nothing better exists', () => {
    const job = extract('<main><h1>Platform Engineer</h1></main>', 'https://careers.nebula-systems.example/team/p2', 'Platform Engineer')
    expect(job.details?.companySource).toBe('host')
  })
})

describe('description cleaning (5.4)', () => {
  it('keeps headings and bullets and drops navigation, cookie banners, footers and duplicates', () => {
    const d = doc(`
      <article>
        <nav>Home Jobs About</nav>
        <div class="cookie-banner">Accept cookies to continue</div>
        <h2>Responsibilities</h2>
        <ul><li>Build APIs</li><li>Review code</li></ul>
        <p>Own the payment platform roadmap.</p>
        <p>Own the payment platform roadmap.</p>
        <footer>Privacy Policy and Terms</footer>
      </article>`)
    const text = cleanJobDescription(d.querySelector('article') as Element)
    expect(text).toContain('## Responsibilities')
    expect(text).toContain('- Build APIs')
    expect(text).toContain('Own the payment platform roadmap.')
    expect(text.split('Own the payment platform roadmap.').length - 1).toBe(1)
    expect(text).not.toContain('Accept cookies')
    expect(text).not.toContain('Privacy Policy')
    expect(text).not.toContain('Home Jobs About')
  })
})

describe('parsers never invent values', () => {
  it('parses lakh and thousand salaries with currency and period', () => {
    expect(parseSalary('₹12 LPA - 18 LPA')).toEqual({ min: 1_200_000, max: 1_800_000, currency: 'INR', period: 'year' })
    expect(parseSalary('$120k-150k')).toEqual({ min: 120_000, max: 150_000, currency: 'USD', period: null })
    expect(parseSalary('Competitive')).toEqual({ min: null, max: null, currency: null, period: null })
    expect(parseSalary(null).min).toBeNull()
  })

  it('parses experience ranges, plus-ranges and freshers', () => {
    expect(parseExperience('3-5 years')).toEqual({ min: 3, max: 5 })
    expect(parseExperience('5+ years')).toEqual({ min: 5, max: null })
    expect(parseExperience('Fresher')).toEqual({ min: 0, max: 1 })
    expect(parseExperience('Competitive')).toBeNull()
  })

  it('returns YYYY-MM-DD only for dates that carry a year', () => {
    expect(parseDateOnly('2026-03-15T00:00:00Z')).toBe('2026-03-15')
    expect(parseDateOnly('Posted 3 days ago')).toBeNull()
    expect(parseDateOnly(null)).toBeNull()
  })

  it('leaves detail fields null when the page does not state them', () => {
    const job = extract('<main><h1>Analyst</h1></main>', 'https://careers.acme.com/a/1', 'Analyst')
    expect(job.details?.salaryMin).toBeNull()
    expect(job.details?.openings).toBeNull()
    expect(job.details?.requiredSkills).toEqual([])
    expect(job.details?.closingDate).toBeNull()
  })
})

describe('AI fallback (Phase 3, grounded)', () => {
  it('is needed only when title or description is missing or thin', () => {
    const base = extract('<main><h1>Analyst</h1></main>', 'https://careers.acme.com/a/2', 'Analyst')
    expect(extractionNeedsAi({ ...base, jobTitle: null })).toBe(true)
    expect(extractionNeedsAi({ ...base, jobTitle: 'Analyst', jobDescription: 'x'.repeat(200) })).toBe(false)
    expect(extractionNeedsAi({ ...base, jobTitle: 'Analyst', jobDescription: 'short' })).toBe(true)
  })

  it('builds an excerpt without form values, navigation or contact details', () => {
    const d = doc(`<main>
      <nav>Sign in</nav>
      <h1>Support Engineer</h1>
      <p>Contact recruiter at jane.doe@acme.com or +91 98765 43210.</p>
      <form><input value="secret-typed-value"><label>Your name</label></form>
    </main>`)
    const text = buildAiExtractionText(d)
    expect(text).toContain('Support Engineer')
    expect(text).not.toContain('jane.doe@acme.com')
    expect(text).not.toContain('98765')
    expect(text).not.toContain('secret-typed-value')
    expect(text).not.toContain('Sign in')
  })

  it('scrubs emails, phone numbers and token-like strings', () => {
    expect(scrubForAi('mail a@b.co now')).toBe('mail [redacted-email] now')
    expect(scrubForAi('Bearer abcdefghijklmnopqrstuv')).toContain('[redacted-token]')
  })

  it('drops AI values that do not appear in the source text', () => {
    const source = 'We are hiring a Platform Engineer for Acme. Skills: Kubernetes, Go.'
    const result = groundAiExtraction(
      { title: 'Chief Wizard', company: 'Acme', skills: ['Kubernetes', 'Quantum Basket Weaving'] },
      source,
    )
    expect(result.title).toBeNull()
    expect(result.company).toBe('Acme')
    expect(result.skills).toEqual(['Kubernetes'])
  })

  it('merge fills only empty fields and records which were AI-assisted', () => {
    const base = extract('<main><h1>Analyst</h1></main>', 'https://careers.acme.com/a/3', '')
    const emptyTitle = { ...base, jobTitle: null, companyName: 'Acme' }
    const merged = mergeAiExtraction(emptyTitle, { title: 'Analyst', company: 'Other Co', skills: ['SQL'] })
    expect(merged.jobTitle).toBe('Analyst')
    expect(merged.companyName).toBe('Acme')
    expect(merged.details?.aiAssistedFields).toEqual(expect.arrayContaining(['jobTitle']))
    expect(merged.details?.requiredSkills).toEqual(['SQL'])
  })

  it('a deterministic title is never replaced by an AI title', () => {
    const base = extract('<main><h1>Analyst</h1></main>', 'https://careers.acme.com/a/4', 'Analyst')
    const merged = mergeAiExtraction({ ...base, jobTitle: 'Analyst' }, { title: 'Analyst', company: null, skills: [] })
    expect(merged.details?.aiAssistedFields).not.toContain('jobTitle')
  })

  it('textAppearsOnPage ignores script content', () => {
    const d = doc('<script>var t="Hidden Title"</script><p>Visible Title</p>')
    expect(textAppearsOnPage(d, 'Visible Title')).toBe(true)
    expect(textAppearsOnPage(d, 'Hidden Title')).toBe(false)
  })
})
